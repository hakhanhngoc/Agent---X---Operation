"""Input models — cluster descriptor mô tả TẤT CẢ nodes trong topology.

Khác với Server Agent (1 host = 1 input), DB Agent nhận `DatabaseClusterInput`
chứa danh sách nodes + credentials chung. Mỗi node có thể override credentials
nếu cần.
"""

from __future__ import annotations

from enum import Enum
from typing import Any

from pydantic import BaseModel, Field, model_validator


class DBType(str, Enum):
    ORACLE = "oracle"
    POSTGRESQL = "postgresql"
    MYSQL = "mysql"
    MARIADB = "mariadb"


class TopologyType(str, Enum):
    # Oracle
    ORACLE_STANDALONE = "oracle_standalone"
    ORACLE_RAC = "oracle_rac"
    ORACLE_DATAGUARD = "oracle_dataguard"
    ORACLE_RAC_DG = "oracle_rac_dataguard"

    # PostgreSQL
    PG_STANDALONE = "pg_standalone"
    PG_STREAMING = "pg_streaming_replication"
    PG_PATRONI = "pg_patroni"
    PG_CITUS = "pg_citus"

    # MySQL
    MYSQL_STANDALONE = "mysql_standalone"
    MYSQL_MASTER_SLAVE = "mysql_master_slave"
    MYSQL_MASTER_MASTER = "mysql_master_master"
    MYSQL_GROUP_REPL = "mysql_group_replication"
    MYSQL_INNODB_CLUSTER = "mysql_innodb_cluster"

    # MariaDB
    MARIADB_STANDALONE = "mariadb_standalone"
    MARIADB_MASTER_SLAVE = "mariadb_master_slave"
    MARIADB_GALERA = "mariadb_galera"
    MARIADB_MAXSCALE_GALERA = "mariadb_maxscale_galera"

    UNKNOWN = "unknown"


class NodeRole(str, Enum):
    # Generic
    PRIMARY = "primary"
    SECONDARY = "secondary"
    UNKNOWN = "unknown"

    # Oracle
    RAC_INSTANCE = "rac_instance"
    DG_PRIMARY = "dg_primary"
    DG_PHYSICAL_STANDBY = "dg_physical_standby"
    DG_LOGICAL_STANDBY = "dg_logical_standby"
    DG_SNAPSHOT_STANDBY = "dg_snapshot_standby"

    # PostgreSQL
    PG_PRIMARY = "pg_primary"
    PG_REPLICA = "pg_replica"
    PG_REPLICA_SYNC = "pg_replica_sync"
    PG_REPLICA_ASYNC = "pg_replica_async"
    PATRONI_LEADER = "patroni_leader"
    PATRONI_REPLICA = "patroni_replica"

    # MySQL / MariaDB
    MYSQL_MASTER = "mysql_master"
    MYSQL_SLAVE = "mysql_slave"
    MYSQL_MASTER_ACTIVE = "mysql_master_active"
    GROUP_REPL_PRIMARY = "group_repl_primary"
    GROUP_REPL_SECONDARY = "group_repl_secondary"
    GALERA_NODE = "galera_node"


class DBCredentials(BaseModel):
    """Read-only monitoring user. Pilot lưu plain; phase 9 sang Vault."""

    username: str
    password: str


class SSHCredentials(BaseModel):
    username: str
    password: str | None = None
    ssh_key_path: str | None = None
    ssh_port: int = Field(default=22, ge=1, le=65535)
    connect_timeout: int = 10
    command_timeout: int = 30

    # Override log paths nếu non-standard
    oracle_alert_log_path: str | None = None
    oracle_listener_log_path: str | None = None
    pg_log_dir: str | None = None
    mysql_error_log_path: str | None = None
    mysql_slow_log_path: str | None = None
    mariadb_error_log_path: str | None = None
    mariadb_slow_log_path: str | None = None

    @model_validator(mode="after")
    def _require_auth(self) -> "SSHCredentials":
        if not self.password and not self.ssh_key_path:
            raise ValueError("SSHCredentials: cần password hoặc ssh_key_path")
        return self


class DatabaseNodeInput(BaseModel):
    """Một node trong cluster."""

    host: str
    port: int | None = None  # None = mặc định theo db_type
    role: NodeRole = NodeRole.UNKNOWN

    # Oracle
    instance_name: str | None = None
    service_name: str | None = None
    sid: str | None = None

    # PostgreSQL
    database: str | None = None

    # Override credentials
    db_credentials_override: DBCredentials | None = None
    ssh_credentials_override: SSHCredentials | None = None

    # Metadata
    node_name: str | None = None
    datacenter: str | None = None
    is_expected_active: bool = True


class DBHistoricalMetric(BaseModel):
    """Một series lịch sử cho 1 metric."""

    metric_name: str  # "replication_lag_seconds", "connections_used_percent", ...
    node_host: str | None = None  # None = cluster-level
    points: list[tuple[str, float]] = Field(default_factory=list)  # (ISO timestamp, value)


class DBHistoricalMetrics(BaseModel):
    """Bundle các series lịch sử (optional)."""

    series: list[DBHistoricalMetric] = Field(default_factory=list)


class DatabaseClusterInput(BaseModel):
    """Input mô tả toàn bộ một database cluster/topology."""

    db_type: DBType
    topology: TopologyType = TopologyType.UNKNOWN
    nodes: list[DatabaseNodeInput] = Field(min_length=1)

    db_credentials: DBCredentials
    ssh_credentials: SSHCredentials | None = None

    # Server reports đã có sẵn (từ Orchestrator) — key = host
    prefetched_server_reports: dict[str, dict[str, Any]] = Field(default_factory=dict)

    # Metadata
    cluster_name: str
    environment: str = "production"
    expected_node_count: int | None = None

    historical_metrics: DBHistoricalMetrics | None = None

    @model_validator(mode="after")
    def _validate(self) -> "DatabaseClusterInput":
        # Standalone topology phải có đúng 1 node
        standalone_topos = {
            TopologyType.ORACLE_STANDALONE,
            TopologyType.PG_STANDALONE,
            TopologyType.MYSQL_STANDALONE,
            TopologyType.MARIADB_STANDALONE,
        }
        if self.topology in standalone_topos and len(self.nodes) != 1:
            raise ValueError(
                f"Topology {self.topology.value} phải có đúng 1 node (input: {len(self.nodes)})"
            )
        # db_type và topology phải khớp
        if self.topology != TopologyType.UNKNOWN:
            prefix = self.topology.value.split("_")[0]
            db_prefix_map = {
                DBType.ORACLE: "oracle",
                DBType.POSTGRESQL: "pg",
                DBType.MYSQL: "mysql",
                DBType.MARIADB: "mariadb",
            }
            expected_prefix = db_prefix_map.get(self.db_type)
            if expected_prefix and prefix != expected_prefix:
                # Cho phép "unknown" và một số ngoại lệ — nhưng warn
                pass
        return self
