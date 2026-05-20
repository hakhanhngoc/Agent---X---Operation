"""DB metrics — kết quả thu thập từ DB queries (cấp node).

Chuẩn hoá metrics cho mọi loại DB; field không áp dụng → None.
"""

from __future__ import annotations

from pydantic import BaseModel, Field


class SessionMetrics(BaseModel):
    total_sessions: int | None = None
    active_sessions: int | None = None
    idle_sessions: int | None = None
    idle_in_transaction: int | None = None  # PG specific
    blocked_sessions: int | None = None
    max_connections: int | None = None
    connections_used_percent: float | None = None


class CacheMetrics(BaseModel):
    """Buffer pool / SGA / shared buffers."""

    buffer_hit_ratio: float | None = None  # 0-100
    cache_size_mb: float | None = None
    cache_used_mb: float | None = None


class TopQuery(BaseModel):
    query_id: str | None = None
    snippet: str  # max 200 chars
    total_time_ms: float | None = None
    calls: int | None = None
    mean_time_ms: float | None = None
    rows: int | None = None


class LockMetrics(BaseModel):
    total_locks: int | None = None
    waiting_locks: int | None = None
    longest_wait_seconds: float | None = None
    blocking_chains: list[str] = Field(default_factory=list)


class StorageMetrics(BaseModel):
    database_size_mb: float | None = None
    largest_table_mb: float | None = None
    tablespace_used_percent: float | None = None  # Oracle / PG tablespace
    wal_size_mb: float | None = None  # PG WAL / MySQL binlog


class ReplicationStatus(BaseModel):
    """Trạng thái replication CỦA NODE NÀY (replica/standby perspective)."""

    role_detected: str | None = None  # "primary" | "replica" | "master" | "slave" | ...
    is_in_recovery: bool | None = None  # PG: pg_is_in_recovery()
    lag_seconds: float | None = None
    lag_bytes: int | None = None
    upstream_host: str | None = None  # Master/primary mà node này stream từ
    io_running: bool | None = None  # MySQL replica
    sql_running: bool | None = None  # MySQL replica
    last_error: str | None = None


class DBCurrentMetrics(BaseModel):
    """Toàn bộ metrics của 1 node DB tại 1 thời điểm check."""

    # Identity
    node_host: str
    db_version: str | None = None
    db_uptime_seconds: int | None = None

    # Core
    sessions: SessionMetrics = Field(default_factory=SessionMetrics)
    cache: CacheMetrics = Field(default_factory=CacheMetrics)
    locks: LockMetrics = Field(default_factory=LockMetrics)
    storage: StorageMetrics = Field(default_factory=StorageMetrics)

    # Replication (perspective của chính node này)
    replication: ReplicationStatus = Field(default_factory=ReplicationStatus)

    # Topology-specific raw data (driver trả về dict thô; topology analyzer parse)
    # Ví dụ: pg_stat_replication rows, SHOW REPLICA STATUS, SHOW STATUS LIKE 'wsrep_%', ...
    topology_raw: dict = Field(default_factory=dict)

    # Top queries / wait events
    top_queries: list[TopQuery] = Field(default_factory=list)
    top_waits: list[str] = Field(default_factory=list)

    # Errors khi thu thập
    collection_errors: list[str] = Field(default_factory=list)


class DBLogAnalysis(BaseModel):
    """Kết quả phân tích SSH log."""

    node_host: str
    total_lines_scanned: int = 0
    critical_patterns: list[str] = Field(default_factory=list)
    warning_patterns: list[str] = Field(default_factory=list)
    info_patterns: list[str] = Field(default_factory=list)
    sample_lines: list[str] = Field(default_factory=list)
    log_files_checked: list[str] = Field(default_factory=list)
    collection_errors: list[str] = Field(default_factory=list)
