"""MySQL / MariaDB collector — standalone + master-slave + galera.

Cùng queries cho cả 2 DB engine; phân biệt qua VERSION() string và
field tồn tại trong topology_raw.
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


_SQL_VERSION = "SELECT VERSION() AS v"
_SQL_UPTIME = "SHOW GLOBAL STATUS LIKE 'Uptime'"

_SQL_MAX_CONN = "SHOW VARIABLES LIKE 'max_connections'"
_SQL_THREADS_CONN = "SHOW GLOBAL STATUS LIKE 'Threads_connected'"
_SQL_THREADS_RUN = "SHOW GLOBAL STATUS LIKE 'Threads_running'"

_SQL_PROCESSLIST_COUNT = "SELECT COUNT(*) AS total FROM information_schema.PROCESSLIST"
_SQL_PROCESSLIST_STATES = """
SELECT
    SUM(STATE = 'Query' OR COMMAND = 'Query') AS active,
    SUM(COMMAND = 'Sleep') AS idle,
    SUM(STATE LIKE 'Waiting for%lock%' OR STATE LIKE '%lock wait%') AS blocked
FROM information_schema.PROCESSLIST
"""

# InnoDB buffer pool hit ratio
_SQL_BUFFER_HITS = """
SELECT
    (SELECT VARIABLE_VALUE FROM performance_schema.global_status
     WHERE VARIABLE_NAME='Innodb_buffer_pool_read_requests') AS reqs,
    (SELECT VARIABLE_VALUE FROM performance_schema.global_status
     WHERE VARIABLE_NAME='Innodb_buffer_pool_reads') AS reads
"""
_SQL_BUFFER_SIZE = "SHOW VARIABLES LIKE 'innodb_buffer_pool_size'"

# Lock waits
_SQL_LOCK_WAITS_56 = """
SELECT COUNT(*) AS waiting
FROM information_schema.INNODB_LOCK_WAITS
"""

# DB size
_SQL_DB_SIZE = """
SELECT COALESCE(SUM(data_length + index_length), 0) AS bytes
FROM information_schema.TABLES
WHERE table_schema NOT IN ('mysql','information_schema','performance_schema','sys')
"""

# Replication — Master side
_SQL_MASTER_STATUS_NEW = "SHOW BINARY LOG STATUS"  # MySQL 8.4+
_SQL_MASTER_STATUS_OLD = "SHOW MASTER STATUS"
_SQL_REPLICA_HOSTS_NEW = "SHOW REPLICAS"  # MySQL 8.0.22+
_SQL_REPLICA_HOSTS_OLD = "SHOW SLAVE HOSTS"

# Replication — Replica side
_SQL_REPLICA_STATUS_NEW = "SHOW REPLICA STATUS"  # MySQL 8.0.22+
_SQL_REPLICA_STATUS_OLD = "SHOW SLAVE STATUS"

# Galera / WSREP
_SQL_WSREP_STATUS = "SHOW GLOBAL STATUS WHERE Variable_name LIKE 'wsrep_%'"

# Group Replication
_SQL_GR_MEMBERS = """
SELECT MEMBER_HOST, MEMBER_PORT, MEMBER_STATE, MEMBER_ROLE
FROM performance_schema.replication_group_members
"""
_SQL_GR_STATS = """
SELECT MEMBER_ID, COUNT_TRANSACTIONS_IN_QUEUE, COUNT_TRANSACTIONS_CHECKED,
       COUNT_CONFLICTS_DETECTED, COUNT_TRANSACTIONS_ROWS_VALIDATING
FROM performance_schema.replication_group_member_stats
"""

# GTID
_SQL_GTID_MODE = "SHOW VARIABLES LIKE 'gtid_mode'"
_SQL_GTID_EXECUTED = "SELECT @@GLOBAL.gtid_executed AS gtid"

# Semisync
_SQL_SEMISYNC_MASTER = "SHOW VARIABLES LIKE 'rpl_semi_sync_%enabled'"

# Top queries from sys schema (MySQL 5.7+) — fallback nếu không có
_SQL_TOP_QUERIES = """
SELECT digest_text AS snippet,
       sum_timer_wait/1000000 AS total_time_ms,
       count_star AS calls,
       avg_timer_wait/1000000 AS mean_time_ms,
       sum_rows_examined AS rows
FROM performance_schema.events_statements_summary_by_digest
ORDER BY sum_timer_wait DESC
LIMIT 5
"""


class MySQLCollector(BaseCollector):
    db_type = "mysql"

    async def collect(
        self, conn: DBConnection, node: DatabaseNodeInput
    ) -> DBCurrentMetrics:
        m = DBCurrentMetrics(node_host=node.host)

        # Version
        rows = await conn.safe_fetch(_SQL_VERSION)
        if rows:
            m.db_version = rows[0].get("v") or rows[0].get("VERSION()")

        is_mariadb = bool(m.db_version) and "mariadb" in (m.db_version or "").lower()
        m.topology_raw["is_mariadb"] = is_mariadb

        # Uptime
        rows = await conn.safe_fetch(_SQL_UPTIME)
        if rows:
            m.db_uptime_seconds = _to_int(rows[0].get("Value"))

        # Sessions
        max_conn = _show_var_val(await conn.safe_fetch(_SQL_MAX_CONN))
        threads_c = _show_status_val(await conn.safe_fetch(_SQL_THREADS_CONN))
        threads_r = _show_status_val(await conn.safe_fetch(_SQL_THREADS_RUN))
        states_rows = await conn.safe_fetch(_SQL_PROCESSLIST_STATES)
        idle = blocked = None
        if states_rows:
            idle = _to_int(states_rows[0].get("idle"))
            blocked = _to_int(states_rows[0].get("blocked"))

        threads_c_int = _to_int(threads_c)
        max_conn_int = _to_int(max_conn)
        m.sessions = SessionMetrics(
            total_sessions=threads_c_int,
            active_sessions=_to_int(threads_r),
            idle_sessions=idle,
            blocked_sessions=blocked,
            max_connections=max_conn_int,
            connections_used_percent=(
                round(threads_c_int / max_conn_int * 100, 2)
                if threads_c_int is not None and max_conn_int
                else None
            ),
        )

        # Buffer pool hit ratio
        rows = await conn.safe_fetch(_SQL_BUFFER_HITS)
        if rows:
            reqs = _to_float(rows[0].get("reqs"))
            reads = _to_float(rows[0].get("reads"))
            if reqs is not None and reads is not None and reqs > 0:
                hit = (1 - reads / reqs) * 100
                m.cache.buffer_hit_ratio = round(hit, 3)
        buf_size = _show_var_val(await conn.safe_fetch(_SQL_BUFFER_SIZE))
        if buf_size:
            try:
                m.cache.cache_size_mb = round(int(buf_size) / 1024 / 1024, 2)
            except (TypeError, ValueError):
                pass

        # Locks
        rows = await conn.safe_fetch(_SQL_LOCK_WAITS_56)
        waiting = _to_int(rows[0].get("waiting")) if rows else None
        m.locks = LockMetrics(waiting_locks=waiting)

        # Storage
        rows = await conn.safe_fetch(_SQL_DB_SIZE)
        if rows:
            bytes_ = _to_int(rows[0].get("bytes")) or 0
            m.storage = StorageMetrics(database_size_mb=round(bytes_ / 1024 / 1024, 2))

        # Replication — try multiple syntaxes
        # Master status (or Binary log status on 8.4+)
        master_status = await conn.safe_fetch(_SQL_MASTER_STATUS_NEW)
        if not master_status:
            master_status = await conn.safe_fetch(_SQL_MASTER_STATUS_OLD)
        m.topology_raw["master_status"] = master_status[0] if master_status else None

        replica_hosts = await conn.safe_fetch(_SQL_REPLICA_HOSTS_NEW)
        if not replica_hosts:
            replica_hosts = await conn.safe_fetch(_SQL_REPLICA_HOSTS_OLD)
        m.topology_raw["replica_hosts"] = replica_hosts

        # Replica status (cho node là slave)
        replica_status = await conn.safe_fetch(_SQL_REPLICA_STATUS_NEW)
        if not replica_status:
            replica_status = await conn.safe_fetch(_SQL_REPLICA_STATUS_OLD)
        m.topology_raw["replica_status"] = replica_status[0] if replica_status else None

        if replica_status:
            r = replica_status[0]
            io_run = (r.get("Slave_IO_Running") or r.get("Replica_IO_Running") or "").lower() == "yes"
            sql_run = (r.get("Slave_SQL_Running") or r.get("Replica_SQL_Running") or "").lower() == "yes"
            sbm = r.get("Seconds_Behind_Master") or r.get("Seconds_Behind_Source")
            upstream = r.get("Master_Host") or r.get("Source_Host")
            m.replication = ReplicationStatus(
                role_detected="mysql_slave" if not is_mariadb else "mariadb_slave",
                io_running=io_run,
                sql_running=sql_run,
                lag_seconds=_to_float(sbm),
                upstream_host=upstream,
                last_error=r.get("Last_Error") or r.get("Last_IO_Error") or None,
            )
        elif master_status:
            m.replication = ReplicationStatus(
                role_detected="mysql_master" if not is_mariadb else "mariadb_master",
            )

        # WSREP status (Galera)
        wsrep_rows = await conn.safe_fetch(_SQL_WSREP_STATUS)
        if wsrep_rows:
            wsrep = {r["Variable_name"]: r["Value"] for r in wsrep_rows if "Variable_name" in r}
            if wsrep:
                m.topology_raw["wsrep"] = wsrep

        # Group Replication
        gr_members = await conn.safe_fetch(_SQL_GR_MEMBERS)
        if gr_members:
            m.topology_raw["gr_members"] = gr_members
            m.topology_raw["gr_stats"] = await conn.safe_fetch(_SQL_GR_STATS)

        # GTID
        gtid_mode = _show_var_val(await conn.safe_fetch(_SQL_GTID_MODE))
        if gtid_mode:
            m.topology_raw["gtid_mode"] = gtid_mode
        gtid_exec = await conn.safe_fetchval(_SQL_GTID_EXECUTED)
        if gtid_exec:
            m.topology_raw["gtid_executed"] = str(gtid_exec)

        # Semisync
        rows = await conn.safe_fetch(_SQL_SEMISYNC_MASTER)
        if rows:
            m.topology_raw["semisync_vars"] = {
                r["Variable_name"]: r["Value"] for r in rows
            }

        # Top queries
        try:
            top_q = await conn.fetch(_SQL_TOP_QUERIES)
            m.top_queries = [
                TopQuery(
                    snippet=(r.get("snippet") or "").strip()[:200],
                    total_time_ms=_to_float(r.get("total_time_ms")),
                    calls=_to_int(r.get("calls")),
                    mean_time_ms=_to_float(r.get("mean_time_ms")),
                    rows=_to_int(r.get("rows")),
                )
                for r in top_q
            ]
        except Exception as e:
            m.collection_errors.append(f"events_statements_summary không khả dụng: {e}")

        return m


def _show_var_val(rows: list[dict]) -> str | None:
    """SHOW VARIABLES → [{Variable_name, Value}] → trả Value của row đầu."""
    if not rows:
        return None
    return rows[0].get("Value")


def _show_status_val(rows: list[dict]) -> str | None:
    if not rows:
        return None
    return rows[0].get("Value")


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
