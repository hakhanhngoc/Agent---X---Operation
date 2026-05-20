"""PostgreSQL collector — queries cho standalone + streaming replication.

Tất cả query đều **read-only** trên catalog views, không tạo session lock.
Chạy với DB user có vai trò `pg_monitor` hoặc `pg_read_all_stats`.
"""

from __future__ import annotations

import structlog

from ..connectors.base import DBConnection
from ..models.input import DatabaseNodeInput
from ..models.metrics import (
    CacheMetrics,
    DBCurrentMetrics,
    LockMetrics,
    ReplicationStatus,
    SessionMetrics,
    StorageMetrics,
    TopQuery,
)
from .base import BaseCollector

log = structlog.get_logger(__name__)


# ---------- SQL ----------

_SQL_VERSION = "SHOW server_version"
_SQL_UPTIME = "SELECT EXTRACT(EPOCH FROM (now() - pg_postmaster_start_time()))::bigint AS uptime"

_SQL_MAX_CONN = "SHOW max_connections"
_SQL_SESSIONS = """
SELECT
    COUNT(*) AS total,
    COUNT(*) FILTER (WHERE state = 'active') AS active,
    COUNT(*) FILTER (WHERE state = 'idle') AS idle,
    COUNT(*) FILTER (WHERE state = 'idle in transaction') AS idle_in_xact,
    COUNT(*) FILTER (WHERE wait_event_type = 'Lock') AS blocked
FROM pg_stat_activity
WHERE pid <> pg_backend_pid()
"""

_SQL_CACHE = """
SELECT
    (sum(blks_hit) * 100.0 / NULLIF(sum(blks_hit) + sum(blks_read), 0))::float AS hit_ratio
FROM pg_stat_database
"""

_SQL_SHARED_BUFFERS = "SHOW shared_buffers"

_SQL_LOCKS = """
SELECT
    COUNT(*) AS total,
    COUNT(*) FILTER (WHERE NOT granted) AS waiting
FROM pg_locks
"""

_SQL_LONGEST_LOCK_WAIT = """
SELECT EXTRACT(EPOCH FROM (now() - query_start))::float AS waiting_seconds
FROM pg_stat_activity
WHERE wait_event_type = 'Lock' AND query_start IS NOT NULL
ORDER BY query_start ASC
LIMIT 1
"""

_SQL_DB_SIZE = "SELECT pg_database_size(current_database())::bigint AS bytes"

_SQL_IS_IN_RECOVERY = "SELECT pg_is_in_recovery()"

# Trên primary: list các replica đang stream
_SQL_PG_STAT_REPLICATION = """
SELECT
    application_name,
    client_addr::text AS client_addr,
    state,
    sync_state,
    pg_wal_lsn_diff(sent_lsn, replay_lsn)::bigint AS replay_lag_bytes,
    EXTRACT(EPOCH FROM write_lag)::float  AS write_lag_seconds,
    EXTRACT(EPOCH FROM flush_lag)::float  AS flush_lag_seconds,
    EXTRACT(EPOCH FROM replay_lag)::float AS replay_lag_seconds,
    backend_start::text AS backend_start
FROM pg_stat_replication
"""

# Replication slots — phát hiện slot inactive giữ WAL
_SQL_PG_REPL_SLOTS = """
SELECT
    slot_name,
    slot_type,
    active,
    COALESCE(pg_wal_lsn_diff(pg_current_wal_lsn(),
        COALESCE(restart_lsn, '0/0'::pg_lsn))::bigint, 0) AS wal_retained_bytes,
    CASE WHEN active THEN
        COALESCE(pg_wal_lsn_diff(pg_current_wal_lsn(),
            COALESCE(confirmed_flush_lsn, restart_lsn, '0/0'::pg_lsn))::bigint, 0)
    ELSE NULL END AS lag_bytes
FROM pg_replication_slots
"""

# Trên replica: trạng thái WAL receiver
_SQL_WAL_RECEIVER = """
SELECT
    status,
    sender_host,
    EXTRACT(EPOCH FROM (now() - last_msg_receipt_time))::float AS seconds_since_last_msg,
    EXTRACT(EPOCH FROM (now() - latest_end_time))::float AS replay_lag_seconds
FROM pg_stat_wal_receiver
"""

_SQL_LAST_REPLAY_LAG = """
SELECT
    CASE WHEN pg_is_in_recovery() THEN
        EXTRACT(EPOCH FROM (now() - pg_last_xact_replay_timestamp()))::float
    ELSE NULL END AS lag_seconds
"""

# Top 5 query theo total_exec_time — yêu cầu extension pg_stat_statements
_SQL_TOP_QUERIES = """
SELECT
    queryid::text AS query_id,
    LEFT(query, 200) AS snippet,
    total_exec_time AS total_time_ms,
    calls,
    mean_exec_time AS mean_time_ms,
    rows
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 5
"""


# ---------- Collector ----------

class PostgresCollector(BaseCollector):
    db_type = "postgresql"

    async def collect(
        self, conn: DBConnection, node: DatabaseNodeInput
    ) -> DBCurrentMetrics:
        m = DBCurrentMetrics(node_host=node.host)

        # Version & uptime
        m.db_version = await conn.safe_fetchval(_SQL_VERSION)
        m.db_uptime_seconds = await conn.safe_fetchval(_SQL_UPTIME)

        # Sessions
        max_conn_raw = await conn.safe_fetchval(_SQL_MAX_CONN)
        max_conn = _to_int(max_conn_raw)
        rows = await conn.safe_fetch(_SQL_SESSIONS)
        if rows:
            r = rows[0]
            total = _to_int(r.get("total"))
            m.sessions = SessionMetrics(
                total_sessions=total,
                active_sessions=_to_int(r.get("active")),
                idle_sessions=_to_int(r.get("idle")),
                idle_in_transaction=_to_int(r.get("idle_in_xact")),
                blocked_sessions=_to_int(r.get("blocked")),
                max_connections=max_conn,
                connections_used_percent=(
                    round(total / max_conn * 100, 2)
                    if total is not None and max_conn
                    else None
                ),
            )

        # Cache
        rows = await conn.safe_fetch(_SQL_CACHE)
        hit = rows[0].get("hit_ratio") if rows else None
        shared_buf = await conn.safe_fetchval(_SQL_SHARED_BUFFERS)
        m.cache = CacheMetrics(
            buffer_hit_ratio=float(hit) if hit is not None else None,
            cache_size_mb=_parse_pg_size_to_mb(shared_buf),
        )

        # Locks
        rows = await conn.safe_fetch(_SQL_LOCKS)
        waiting = total_l = None
        if rows:
            total_l = _to_int(rows[0].get("total"))
            waiting = _to_int(rows[0].get("waiting"))
        longest_wait = await conn.safe_fetchval(_SQL_LONGEST_LOCK_WAIT)
        m.locks = LockMetrics(
            total_locks=total_l,
            waiting_locks=waiting,
            longest_wait_seconds=float(longest_wait) if longest_wait is not None else None,
        )

        # Storage
        db_bytes = await conn.safe_fetchval(_SQL_DB_SIZE)
        m.storage = StorageMetrics(
            database_size_mb=(round(db_bytes / 1024 / 1024, 2) if db_bytes else None),
        )

        # Replication status (perspective của node này)
        is_in_recovery = await conn.safe_fetchval(_SQL_IS_IN_RECOVERY)
        m.replication = ReplicationStatus(
            is_in_recovery=bool(is_in_recovery) if is_in_recovery is not None else None,
            role_detected="replica" if is_in_recovery else "primary",
        )

        if is_in_recovery:
            # Node này là replica → check lag từ pg_last_xact_replay_timestamp
            lag = await conn.safe_fetchval(_SQL_LAST_REPLAY_LAG)
            if lag is not None:
                m.replication.lag_seconds = float(lag)
            # Lấy thông tin sender
            wal_recv = await conn.safe_fetch(_SQL_WAL_RECEIVER)
            if wal_recv:
                m.replication.upstream_host = wal_recv[0].get("sender_host")
                m.topology_raw["wal_receiver"] = wal_recv[0]

        # Topology raw — luôn collect cả 2 phía để topology analyzer dùng
        m.topology_raw["pg_stat_replication"] = await conn.safe_fetch(_SQL_PG_STAT_REPLICATION)
        m.topology_raw["pg_replication_slots"] = await conn.safe_fetch(_SQL_PG_REPL_SLOTS)
        m.topology_raw["is_in_recovery"] = bool(is_in_recovery) if is_in_recovery is not None else None

        # Top queries (extension pg_stat_statements có thể không có)
        try:
            top_q = await conn.fetch(_SQL_TOP_QUERIES)
            m.top_queries = [
                TopQuery(
                    query_id=str(r.get("query_id")) if r.get("query_id") else None,
                    snippet=(r.get("snippet") or "").strip().replace("\n", " ")[:200],
                    total_time_ms=_to_float(r.get("total_time_ms")),
                    calls=_to_int(r.get("calls")),
                    mean_time_ms=_to_float(r.get("mean_time_ms")),
                    rows=_to_int(r.get("rows")),
                )
                for r in top_q
            ]
        except Exception as e:
            m.collection_errors.append(f"pg_stat_statements không khả dụng: {e}")

        return m


# ---------- helpers ----------

def _to_int(v) -> int | None:
    try:
        return int(v) if v is not None else None
    except (TypeError, ValueError):
        return None


def _to_float(v) -> float | None:
    try:
        return float(v) if v is not None else None
    except (TypeError, ValueError):
        return None


def _parse_pg_size_to_mb(value: str | None) -> float | None:
    """PG settings như '128MB' → 128.0; '2GB' → 2048.0."""
    if not value:
        return None
    v = value.strip().upper()
    try:
        if v.endswith("MB"):
            return float(v[:-2])
        if v.endswith("GB"):
            return float(v[:-2]) * 1024
        if v.endswith("KB"):
            return float(v[:-2]) / 1024
        if v.endswith("TB"):
            return float(v[:-2]) * 1024 * 1024
        if v.endswith("B"):
            return float(v[:-1]) / 1024 / 1024
        return float(v)
    except ValueError:
        return None
