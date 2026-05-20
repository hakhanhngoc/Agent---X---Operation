# Database Health Check Agent — Telco AIOps
> Tài liệu đặc tả kỹ thuật chi tiết cho Claude Code  
> Hỗ trợ: Oracle, PostgreSQL, MariaDB, MySQL  
> Topology: Standalone · RAC · Master-Slave · Galera Cluster · Streaming Replication · Always On  
> Nguồn dữ liệu: **DB queries** + **SSH log analysis** + **Server OS health** (tái dùng Server Agent)

---

## 1. Tổng quan

### 1.1 Bối cảnh

Agent này là **Agent thứ 2** trong hệ sinh thái multi-agent AIOps Telco, tích hợp sâu với `Server Health Check Agent`. Pattern: thu thập → phân tích → LLM reasoning → đề xuất cho human phê duyệt.

Trong môi trường Telco thực tế, database **không bao giờ chạy standalone**. Hầu hết các hệ thống production đều triển khai theo cluster/HA topology để đảm bảo tính sẵn sàng. Agent phải hiểu được toàn bộ topology, đánh giá sức khỏe **của cả cluster** chứ không chỉ từng node đơn lẻ.

Ngoài ra, nhiều vấn đề DB thực chất có **nguyên nhân gốc từ tầng OS**: RAM thiếu → buffer pool bị thu hẹp, disk IOPS bão hòa → I/O wait tăng, network bão hòa → replication lag. Agent phải phát hiện được correlation này.

### 1.2 Topology được hỗ trợ

| DB Type | Topology | Mô tả |
|---------|----------|-------|
| **Oracle** | Standalone | 1 instance, 1 server |
| | RAC (Real Application Clusters) | N instances trên N servers, shared storage |
| | Data Guard (Primary + Standby) | Primary + 1/nhiều standby (physical/logical) |
| | RAC + Data Guard | RAC primary + RAC/single standby |
| **PostgreSQL** | Standalone | 1 instance |
| | Streaming Replication | Primary + N replicas (sync/async) |
| | Patroni HA | Auto-failover cluster dùng etcd/Consul |
| | Citus | Distributed/sharded cluster |
| **MySQL** | Standalone | 1 instance |
| | Master-Slave (async) | 1 master + N slaves |
| | Master-Master (active-active) | 2 masters replicate nhau |
| | Group Replication | MySQL InnoDB Cluster |
| | MySQL Router + InnoDB Cluster | Full HA stack |
| **MariaDB** | Standalone | 1 instance |
| | Master-Slave | 1 master + N slaves |
| | Galera Cluster | Multi-master synchronous replication |
| | MaxScale + Galera | HA stack với proxy |

### 1.3 Nguyên tắc thiết kế

- **Cluster-first thinking** — luôn đánh giá sức khỏe của cả cluster, không chỉ từng node
- **Agent chỉ đề xuất, không tự hành động** — mọi hành động cần human approve
- **Read-Only** — KHÔNG chạy DML/DDL nào
- **Parallel collection** — tất cả nodes trong cluster được check đồng thời
- **Topology-aware analysis** — LLM hiểu role của từng node (primary/standby/witness...)
- **Correlation-aware** — phát hiện mối liên hệ OS↔DB xuyên tầng
- **Reuse không rewrite** — tái dùng `ServerCollector` từ Server Agent

---

## 2. Mô hình Input — Cluster-centric

### 2.1 Thiết kế tổng thể

Input không còn là một node đơn lẻ mà là **một cluster descriptor** mô tả toàn bộ topology:

```
DatabaseClusterInput
    │
    ├── topology_type: standalone | rac | dataguard | streaming_replication
    │                              | patroni | galera | master_slave | group_replication
    │
    ├── nodes: list[DatabaseNodeInput]   ← Danh sách TẤT CẢ nodes trong cluster
    │     ├── node[0]: role=primary,   host=10.1.2.100, ...
    │     ├── node[1]: role=standby,   host=10.1.2.101, ...
    │     └── node[2]: role=standby,   host=10.1.2.102, ...
    │
    ├── cluster_credentials: ClusterCredentials  ← Thông tin kết nối DB
    ├── ssh_credentials: SSHCredentials          ← SSH dùng chung cho tất cả nodes
    │
    └── metadata: cluster_name, environment, expected_node_count, ...
```

### 2.2 Models Input chi tiết

```python
class DatabaseClusterInput(BaseModel):
    """Input mô tả toàn bộ một database cluster/topology"""
    
    # Loại DB và topology
    db_type: Literal["oracle", "postgresql", "mariadb", "mysql"]
    topology: TopologyType
    
    # Tất cả nodes trong cluster
    nodes: list[DatabaseNodeInput]           # Ít nhất 1 node
    
    # Credentials — dùng chung cho tất cả nodes (hoặc override per-node)
    db_credentials: DBCredentials
    ssh_credentials: SSHCredentials | None = None
    
    # Prefetched server reports (từ Orchestrator — tránh SSH lại)
    # key = node IP hoặc hostname
    prefetched_server_reports: dict[str, ServerHealthReport] = {}
    
    # Metadata
    cluster_name: str                        # VD: "PROD-BILLING-ORACLE-RAC"
    environment: Literal["production", "staging", "development"] = "production"
    expected_node_count: int | None = None   # Để phát hiện node bị mất
    
    # Historical data (optional)
    historical_metrics: DBHistoricalMetrics | None = None


class TopologyType(str, Enum):
    # Oracle
    STANDALONE          = "standalone"
    ORACLE_RAC          = "oracle_rac"
    ORACLE_DATAGUARD    = "oracle_dataguard"
    ORACLE_RAC_DG       = "oracle_rac_dataguard"    # RAC + Data Guard
    
    # PostgreSQL
    PG_STANDALONE       = "pg_standalone"
    PG_STREAMING        = "pg_streaming_replication"
    PG_PATRONI          = "pg_patroni"
    PG_CITUS            = "pg_citus"
    
    # MySQL
    MYSQL_STANDALONE    = "mysql_standalone"
    MYSQL_MASTER_SLAVE  = "mysql_master_slave"
    MYSQL_MASTER_MASTER = "mysql_master_master"
    MYSQL_GROUP_REPL    = "mysql_group_replication"
    MYSQL_INNODB_CLUSTER = "mysql_innodb_cluster"
    
    # MariaDB
    MARIADB_STANDALONE  = "mariadb_standalone"
    MARIADB_MASTER_SLAVE = "mariadb_master_slave"
    MARIADB_GALERA      = "mariadb_galera"
    MARIADB_MAXSCALE_GALERA = "mariadb_maxscale_galera"


class NodeRole(str, Enum):
    # Generic
    PRIMARY             = "primary"
    SECONDARY           = "secondary"       # Tổng quát cho replica/slave/standby
    
    # Oracle RAC specific
    RAC_INSTANCE        = "rac_instance"    # Tất cả nodes trong RAC đều active
    
    # Oracle Data Guard specific
    DG_PRIMARY          = "dg_primary"
    DG_PHYSICAL_STANDBY = "dg_physical_standby"
    DG_LOGICAL_STANDBY  = "dg_logical_standby"
    DG_SNAPSHOT_STANDBY = "dg_snapshot_standby"
    
    # PostgreSQL specific
    PG_PRIMARY          = "pg_primary"
    PG_REPLICA          = "pg_replica"          # Hot standby
    PG_REPLICA_SYNC     = "pg_replica_sync"     # Synchronous replica
    PG_REPLICA_ASYNC    = "pg_replica_async"    # Asynchronous replica
    PATRONI_LEADER      = "patroni_leader"
    PATRONI_REPLICA     = "patroni_replica"
    
    # MySQL/MariaDB specific
    MYSQL_MASTER        = "mysql_master"
    MYSQL_SLAVE         = "mysql_slave"
    MYSQL_MASTER_ACTIVE = "mysql_master_active"   # Master-master: cả hai đều active
    GROUP_REPL_PRIMARY  = "group_repl_primary"
    GROUP_REPL_SECONDARY = "group_repl_secondary"
    GALERA_NODE         = "galera_node"           # Tất cả Galera nodes đều active
    
    # Unknown — agent sẽ tự detect
    UNKNOWN             = "unknown"


class DatabaseNodeInput(BaseModel):
    """Mô tả một node trong cluster"""
    
    host: str                                # IP hoặc hostname
    port: int | None = None                  # Override port mặc định nếu cần
    role: NodeRole = NodeRole.UNKNOWN        # Agent tự detect nếu UNKNOWN
    
    # Oracle specific
    instance_name: str | None = None         # RAC instance name (VD: BILLING1, BILLING2)
    service_name: str | None = None          # Oracle service name
    sid: str | None = None                   # Oracle SID
    
    # PostgreSQL specific
    database: str | None = None             # PG database name
    
    # Override credentials nếu node này có user/pass khác
    db_credentials_override: DBCredentials | None = None
    ssh_credentials_override: SSHCredentials | None = None
    
    # Node metadata
    node_name: str | None = None             # Tên hiển thị (VD: "rac-node-1")
    datacenter: str | None = None            # DC location (cho DR setup)
    is_expected_active: bool = True          # False = node này thường bị tắt (DR standby)


class DBCredentials(BaseModel):
    username: str                            # DB monitoring user (read-only)
    password: str


class SSHCredentials(BaseModel):
    username: str                            # OS monitoring user
    password: str | None = None
    ssh_key_path: str | None = None          # Ưu tiên key hơn password
    ssh_port: int = 22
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
```

### 2.3 Ví dụ Input theo topology

#### Oracle RAC (3 nodes)
```python
DatabaseClusterInput(
    db_type="oracle",
    topology=TopologyType.ORACLE_RAC,
    cluster_name="PROD-BILLING-RAC",
    environment="production",
    expected_node_count=3,
    nodes=[
        DatabaseNodeInput(host="10.1.2.100", instance_name="BILLING1",
                          service_name="BILLING", role=NodeRole.RAC_INSTANCE),
        DatabaseNodeInput(host="10.1.2.101", instance_name="BILLING2",
                          service_name="BILLING", role=NodeRole.RAC_INSTANCE),
        DatabaseNodeInput(host="10.1.2.102", instance_name="BILLING3",
                          service_name="BILLING", role=NodeRole.RAC_INSTANCE),
    ],
    db_credentials=DBCredentials(username="monitoring", password="xxx"),
    ssh_credentials=SSHCredentials(username="monitoring-agent",
                                   ssh_key_path="/home/user/.ssh/monitoring_key"),
)
```

#### Oracle RAC + Data Guard (RAC Primary + Single Standby)
```python
DatabaseClusterInput(
    db_type="oracle",
    topology=TopologyType.ORACLE_RAC_DG,
    cluster_name="PROD-CORE-RAC-DG",
    nodes=[
        # RAC Primary — 2 nodes
        DatabaseNodeInput(host="10.1.2.100", instance_name="CORE1",
                          role=NodeRole.DG_PRIMARY, datacenter="DC1"),
        DatabaseNodeInput(host="10.1.2.101", instance_name="CORE2",
                          role=NodeRole.DG_PRIMARY, datacenter="DC1"),
        # Data Guard Standby — DC2
        DatabaseNodeInput(host="10.1.3.100", instance_name="CORE_STB",
                          role=NodeRole.DG_PHYSICAL_STANDBY, datacenter="DC2",
                          is_expected_active=True),   # Physical standby luôn mount
    ],
    db_credentials=DBCredentials(username="monitoring", password="xxx"),
    ssh_credentials=SSHCredentials(username="monitoring-agent",
                                   ssh_key_path="/home/user/.ssh/monitoring_key"),
)
```

#### PostgreSQL Streaming Replication (1 Primary + 2 Replicas)
```python
DatabaseClusterInput(
    db_type="postgresql",
    topology=TopologyType.PG_STREAMING,
    cluster_name="PROD-CRM-PG",
    nodes=[
        DatabaseNodeInput(host="10.1.2.200", database="crm_db",
                          role=NodeRole.PG_PRIMARY),
        DatabaseNodeInput(host="10.1.2.201", database="crm_db",
                          role=NodeRole.PG_REPLICA_SYNC,
                          node_name="replica-sync-01"),
        DatabaseNodeInput(host="10.1.2.202", database="crm_db",
                          role=NodeRole.PG_REPLICA_ASYNC,
                          node_name="replica-async-01"),
    ],
    db_credentials=DBCredentials(username="monitoring", password="xxx"),
    ssh_credentials=SSHCredentials(username="monitoring-agent",
                                   ssh_key_path="/home/user/.ssh/monitoring_key"),
)
```

#### MariaDB Galera Cluster (3 nodes)
```python
DatabaseClusterInput(
    db_type="mariadb",
    topology=TopologyType.MARIADB_GALERA,
    cluster_name="PROD-SMS-GALERA",
    expected_node_count=3,
    nodes=[
        DatabaseNodeInput(host="10.1.2.300", role=NodeRole.GALERA_NODE,
                          node_name="galera-01"),
        DatabaseNodeInput(host="10.1.2.301", role=NodeRole.GALERA_NODE,
                          node_name="galera-02"),
        DatabaseNodeInput(host="10.1.2.302", role=NodeRole.GALERA_NODE,
                          node_name="galera-03"),
    ],
    db_credentials=DBCredentials(username="monitoring", password="xxx"),
    ssh_credentials=SSHCredentials(username="monitoring-agent",
                                   ssh_key_path="/home/user/.ssh/monitoring_key"),
)
```

#### MySQL Master-Slave (1 Master + 2 Slaves)
```python
DatabaseClusterInput(
    db_type="mysql",
    topology=TopologyType.MYSQL_MASTER_SLAVE,
    cluster_name="PROD-VOUCHER-MYSQL",
    nodes=[
        DatabaseNodeInput(host="10.1.2.400", role=NodeRole.MYSQL_MASTER,
                          node_name="mysql-master"),
        DatabaseNodeInput(host="10.1.2.401", role=NodeRole.MYSQL_SLAVE,
                          node_name="mysql-slave-01"),
        DatabaseNodeInput(host="10.1.2.402", role=NodeRole.MYSQL_SLAVE,
                          node_name="mysql-slave-02"),
    ],
    db_credentials=DBCredentials(username="monitoring", password="xxx"),
    ssh_credentials=SSHCredentials(username="monitoring-agent",
                                   ssh_key_path="/home/user/.ssh/monitoring_key"),
)
```

---

## 3. Output — Cluster Health Report

### 3.1 Cấu trúc Output

```python
class DatabaseClusterHealthReport(BaseModel):
    """Báo cáo sức khỏe toàn bộ cluster"""
    
    # Metadata
    cluster_name: str
    db_type: str
    topology: str
    environment: str
    check_timestamp: datetime
    check_duration_seconds: float
    
    # ── CLUSTER LEVEL ─────────────────────────────────────────────
    cluster_status: ClusterStatus
    cluster_health_score: int            # 0-100, tổng hợp từ tất cả nodes
    
    # Đánh giá tổng thể cluster
    cluster_issues: list[ClusterIssue]  # Vấn đề ở cấp cluster (không phải node đơn lẻ)
    
    # ── NODE LEVEL ────────────────────────────────────────────────
    node_reports: list[NodeHealthReport] # Báo cáo chi tiết từng node
    
    # ── TOPOLOGY SPECIFIC ─────────────────────────────────────────
    topology_analysis: TopologyAnalysis  # Phân tích đặc thù theo topology
    
    # ── REPLICATION / CLUSTER STATE ───────────────────────────────
    replication_health: ReplicationHealth | None
    
    # ── CORRELATION & RECOMMENDATIONS ─────────────────────────────
    cross_node_correlations: list[CrossNodeCorrelation]  # Tương quan giữa các nodes
    os_db_correlations: list[OSDBCorrelation]            # Tương quan OS↔DB
    recommendations: list[Recommendation]
    
    # LLM analysis
    llm_analysis_summary: str            # Tiếng Việt, nhận xét toàn cluster
    
    # Errors
    collection_errors: dict[str, list[str]]  # key = node host


class ClusterStatus(BaseModel):
    status: Literal["HEALTHY", "DEGRADED", "CRITICAL", "SPLIT_BRAIN", "PARTIAL_DOWN", "DOWN"]
    available_nodes: int
    total_nodes: int
    quorum_ok: bool | None               # None nếu topology không có quorum concept
    data_loss_risk: bool                 # True nếu có nguy cơ mất data
    service_impact: str                  # Mô tả ảnh hưởng đến dịch vụ
    
    # Ví dụ status:
    # HEALTHY: tất cả nodes OK, replication bình thường
    # DEGRADED: một số nodes có warning, replication lag nhưng vẫn hoạt động
    # CRITICAL: primary có vấn đề nghiêm trọng, hoặc replication bị đứt
    # SPLIT_BRAIN: Galera/Group Replication bị split, 2 nhóm không thấy nhau
    # PARTIAL_DOWN: một số nodes down, nhưng cluster vẫn có quorum
    # DOWN: toàn bộ cluster không hoạt động


class NodeHealthReport(BaseModel):
    """Báo cáo sức khỏe một node trong cluster"""
    
    # Node info
    node_host: str
    node_name: str | None
    role: str                            # Role thực tế detect được (không phải input)
    detected_role: str                   # Role agent tự detect qua DB query
    role_mismatch: bool                  # True nếu input role != detected role
    
    # Trạng thái node
    node_status: Literal["HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"]
    node_health_score: int               # 0-100
    db_version: str | None
    
    # Ba nguồn dữ liệu
    db_metrics: DBCurrentMetrics | None
    log_analysis: DBLogAnalysis | None
    server_report: ServerHealthReport | None
    
    # Issues từ node này
    issues: list[Issue]
    
    # OS↔DB correlations riêng của node này
    os_db_correlations: list[OSDBCorrelation]
    
    # Errors
    collection_errors: list[str]


class TopologyAnalysis(BaseModel):
    """Phân tích đặc thù theo topology — khác nhau cho từng loại"""
    topology_type: str
    
    # Generic replication metrics
    replication_healthy: bool
    replication_issues: list[str]
    
    # Topology-specific details — chỉ một trong số này được populate
    oracle_rac: OracleRACAnalysis | None = None
    oracle_dataguard: OracleDataGuardAnalysis | None = None
    pg_replication: PGReplicationAnalysis | None = None
    mysql_replication: MySQLReplicationAnalysis | None = None
    galera: GaleraClusterAnalysis | None = None


class ReplicationHealth(BaseModel):
    """Tổng quan replication health của cluster"""
    overall_status: str              # "OK" | "LAG" | "BROKEN" | "NOT_APPLICABLE"
    max_lag_seconds: float | None
    max_lag_node: str | None
    broken_pairs: list[ReplicationPair]   # Các cặp replication bị đứt
    lagging_pairs: list[ReplicationPair]  # Các cặp đang lag


class ReplicationPair(BaseModel):
    source_host: str
    target_host: str
    lag_seconds: float | None
    status: str
    error_message: str | None


class CrossNodeCorrelation(BaseModel):
    """Tương quan giữa các nodes trong cluster"""
    severity: str
    affected_nodes: list[str]
    pattern: str                     # VD: "tất cả nodes cùng tăng CPU đột biến"
    explanation: str
    likely_cause: str                # VD: "batch job chạy đồng thời", "GC storm", "storage issue"


class OSDBCorrelation(BaseModel):
    """Tương quan OS↔DB (xem Section 6.3)"""
    severity: str
    node_host: str
    os_issue: str
    db_symptom: str
    correlation_type: str            # "LIKELY_CAUSE" | "CONTRIBUTING_FACTOR" | "COINCIDENCE"
    explanation: str
    recommended_layer: str           # "OS" | "DB" | "BOTH"


class Recommendation(BaseModel):
    priority: int
    scope: Literal["CLUSTER", "NODE", "OS"]  # Phạm vi tác động
    target_node: str | None          # None = áp dụng toàn cluster
    action: str
    reason: str
    risk_if_done: str
    risk_if_not_done: str
    rollback_plan: str
    layer: Literal["OS", "DB", "REPLICATION", "LOG_INVESTIGATION", "CLUSTER_CONFIG"]
    requires_approval_level: str     # "L1" | "L2" | "L3" | "DBA" | "SA"
    sql_commands: list[str]
    os_commands: list[str]
    requires_maintenance_window: bool = False
```

### 3.2 Topology-Specific Analysis Models

```python
class OracleRACAnalysis(BaseModel):
    """Oracle RAC specific health"""
    cluster_name: str                # VD: "BILLING-RAC"
    active_instances: int
    expected_instances: int
    instance_details: list[RACInstanceDetail]
    
    # RAC-specific metrics
    interconnect_health: str         # "OK" | "DEGRADED" | "CRITICAL"
    interconnect_latency_ms: float | None
    gc_cr_block_latency_ms: float | None   # Global Cache CR block receive time
    gc_current_block_latency_ms: float | None
    
    # Load balancing
    load_distribution: dict[str, float]   # instance_name → % of total load
    load_imbalance_detected: bool
    
    # RAC-specific waits
    top_cluster_waits: list[str]     # "gc buffer busy", "gc cr request", v.v.
    
    # Voting disk / OCR
    voting_disk_status: str | None   # "OK" | "MISSING" | "INACCESSIBLE"
    ocr_status: str | None


class RACInstanceDetail(BaseModel):
    instance_name: str
    host: str
    status: str                      # "OPEN" | "MOUNTED" | "DOWN"
    active_sessions: int
    cpu_usage_percent: float | None
    top_waits: list[str]


class OracleDataGuardAnalysis(BaseModel):
    """Oracle Data Guard specific health"""
    protection_mode: str             # "MAXIMUM PROTECTION" | "MAXIMUM AVAILABILITY" | "MAXIMUM PERFORMANCE"
    protection_level: str            # Actual level đang hoạt động
    
    primary_host: str
    standby_details: list[StandbyDetail]
    
    # Transport status
    transport_status: str            # "OK" | "ERROR" | "STOPPED"
    apply_lag_seconds: float | None  # Lag giữa primary và best standby
    transport_lag_seconds: float | None
    
    # Fast Start Failover
    fsfo_enabled: bool
    fsfo_target: str | None
    
    # Data Guard Broker
    broker_status: str | None        # "ENABLED" | "DISABLED" | "ERROR"


class StandbyDetail(BaseModel):
    host: str
    standby_type: str                # "PHYSICAL" | "LOGICAL" | "SNAPSHOT"
    database_mode: str               # "MOUNT" | "READ ONLY" | "READ ONLY WITH APPLY"
    apply_mode: str                  # "ONLINE REDO LOG" | "ARCHIVED LOG"
    apply_lag_seconds: float | None
    transport_lag_seconds: float | None
    status: str                      # "SYNCHRONIZED" | "LAGGING" | "ERROR" | "DISCONNECTED"
    error_message: str | None
    datacenter: str | None


class PGReplicationAnalysis(BaseModel):
    """PostgreSQL Streaming Replication health"""
    primary_host: str
    replica_details: list[PGReplicaDetail]
    
    # WAL
    wal_sender_count: int
    wal_level: str                   # "replica" | "logical"
    
    # Replication slots
    replication_slots: list[PGReplicationSlot]
    inactive_slots: int              # Nguy hiểm: WAL tích lũy
    
    # Patroni (nếu có)
    patroni_cluster_status: str | None
    patroni_leader: str | None
    patroni_timeline: int | None


class PGReplicaDetail(BaseModel):
    host: str
    application_name: str
    sync_state: str                  # "sync" | "async" | "quorum"
    replay_lag_bytes: int | None
    replay_lag_seconds: float | None
    write_lag_seconds: float | None
    flush_lag_seconds: float | None
    state: str                       # "streaming" | "catchup" | "backup" | "unknown"


class PGReplicationSlot(BaseModel):
    slot_name: str
    slot_type: str                   # "physical" | "logical"
    active: bool
    wal_retained_bytes: int          # Lượng WAL bị giữ lại
    lag_bytes: int | None


class MySQLReplicationAnalysis(BaseModel):
    """MySQL Master-Slave / Group Replication health"""
    topology_type: str
    master_host: str | None
    
    # Slave/Replica details
    replica_details: list[MySQLReplicaDetail]
    
    # Group Replication (nếu dùng)
    group_replication_status: str | None
    group_members: list[dict] | None
    primary_member: str | None       # Trong single-primary mode
    
    # GTID
    gtid_mode: str                   # "OFF" | "ON" | "ON_PERMISSIVE"
    gtid_inconsistencies: list[str]  # Bất nhất GTID giữa nodes
    
    # Semisync
    semisync_master_enabled: bool
    semisync_slave_enabled: bool


class MySQLReplicaDetail(BaseModel):
    host: str
    io_running: bool                 # Replica_IO_Running
    sql_running: bool                # Replica_SQL_Running
    seconds_behind_source: float | None
    last_io_error: str | None
    last_sql_error: str | None
    relay_log_space_mb: float | None
    executed_gtid_set: str | None
    retrieved_gtid_set: str | None


class GaleraClusterAnalysis(BaseModel):
    """Galera Cluster health"""
    cluster_name: str                # wsrep_cluster_name
    cluster_size: int                # Số node thực tế
    expected_size: int               # Số node mong đợi
    quorum_ok: bool
    
    # Cluster state
    primary_component: bool          # True nếu cluster đang ở Primary Component
    split_brain_detected: bool       # Cực kỳ nguy hiểm
    
    # Node details
    node_details: list[GaleraNodeDetail]
    
    # Cluster metrics
    flow_control_paused_total: float  # Tổng thời gian flow control paused
    avg_cert_deps_distance: float    # Higher = more parallel apply
    cluster_conf_id: int             # Cluster configuration ID (thay đổi khi có node join/leave)
    last_committed: dict[str, int]   # node → last committed seqno (để detect lag)
    
    # MaxScale (nếu có)
    maxscale_status: str | None


class GaleraNodeDetail(BaseModel):
    host: str
    node_name: str | None
    state: str                       # "Synced" | "Donor/Desynced" | "Joined" | "Joining" | "Initialized"
    status: str                      # "Primary" | "Non-Primary"
    local_send_queue_avg: float      # Queue outbound — cao = network/peer chậm
    local_recv_queue_avg: float      # Queue inbound — cao = node này xử lý chậm
    flow_control_paused: float       # % thời gian bị pause
    wsrep_ready: bool
    wsrep_connected: bool
    last_committed_seqno: int
    lag_seqno: int                   # So với node có seqno cao nhất
```

---

## 4. Metrics cần thu thập theo topology

### 4.1 Oracle RAC — Metrics bổ sung (ngoài metrics standalone)

#### Cluster Interconnect
| Metric | View | Ngưỡng Warning | Ngưỡng Critical |
|--------|------|----------------|-----------------|
| `gc_cr_block_receive_time` | `V$SYSSTAT` | >1ms avg | >5ms avg |
| `gc_current_block_receive_time` | `V$SYSSTAT` | >1ms avg | >5ms avg |
| `interconnect_throughput_mbps` | `V$CLUSTER_INTERCONNECTS` | — | — |
| `gc_buffer_busy_waits` | `V$SYSTEM_EVENT` | Tăng đột biến | — |
| `gcs_cr_blocks_served` | `V$CR_BLOCK_SERVER` | — | — |

#### RAC Instance Status
| Metric | View | Ngưỡng |
|--------|------|--------|
| `instance_status` | `GV$INSTANCE` | DOWN = CRITICAL |
| `active_instances` | `GV$ACTIVE_INSTANCES` | < expected = CRITICAL |
| `instance_load_percent` | Tính từ `GV$SESSION` | Imbalance >30% = WARNING |
| `voting_disk_status` | `crsctl status votedisk` (SSH) | Bất kỳ lỗi = CRITICAL |
| `ocr_status` | `ocrcheck` (SSH) | Bất kỳ lỗi = CRITICAL |

#### RAC-specific Waits (cần check trên từng instance)
```sql
-- Top cluster waits trên từng instance
SELECT inst_id, event, total_waits, time_waited_micro/1000000 time_waited_sec
FROM GV$SYSTEM_EVENT
WHERE event IN (
    'gc cr block 2-way', 'gc cr block 3-way', 'gc cr grant 2-way',
    'gc buffer busy acquire', 'gc buffer busy release',
    'gc current block 2-way', 'gc current grant 2-way',
    'DFS lock handle', 'enq: TX - row lock contention'
)
ORDER BY inst_id, time_waited_micro DESC;
```

### 4.2 Oracle Data Guard — Metrics bổ sung

#### Trên Primary
| Metric | View | Ngưỡng Warning | Ngưỡng Critical |
|--------|------|----------------|-----------------|
| `dg_protection_mode` | `V$DATABASE` | — | NOARCHIVELOG mode |
| `log_mode` | `V$DATABASE` | NOARCHIVELOG = Warning | — |
| `dataguard_broker_status` | `V$DG_BROKER_CONFIG` | ERROR | — |
| `redo_transport_status` per standby | `V$ARCHIVE_DEST_STATUS` | ERROR/DEFERRED | FAILED |
| `gap_status` per standby | `V$ARCHIVE_GAP` | Có gap | — |

#### Trên Standby
| Metric | View | Ngưỡng Warning | Ngưỡng Critical |
|--------|------|----------------|-----------------|
| `apply_lag` | `V$DATAGUARD_STATS` WHERE name='apply lag' | >60s | >300s |
| `transport_lag` | `V$DATAGUARD_STATS` WHERE name='transport lag' | >30s | >120s |
| `database_mode` | `V$DATABASE` | MOUNT (expected READ ONLY) = Warning | — |
| `mrp_status` | `V$MANAGED_STANDBY` | STOPPED = CRITICAL | — |
| `redo_apply_rate_mbps` | `V$RECOVERY_PROGRESS` | Thấp hơn bình thường | — |
| `apply_finish_time` | `V$DATAGUARD_STATS` | — | — |

### 4.3 PostgreSQL Streaming Replication

#### Trên Primary
| Metric | View | Ngưỡng Warning | Ngưỡng Critical |
|--------|------|----------------|-----------------|
| `wal_sender_count` | `pg_stat_replication` | 0 (khi có replica) = CRITICAL | — |
| `replication_lag_bytes` per replica | `pg_wal_lsn_diff()` | >100MB | >1GB |
| `replication_lag_seconds` per replica | `pg_last_xact_replay_timestamp()` | >60s | >300s |
| `inactive_replication_slots` | `pg_replication_slots` | >0 | — |
| `wal_retained_per_slot_gb` | `pg_replication_slots` | >10GB | >50GB |
| `sync_replicas_count` | `pg_stat_replication` WHERE sync_state='sync' | < expected sync count | — |

#### Trên Replica
| Metric | View | Ngưỡng Warning | Ngưỡng Critical |
|--------|------|----------------|-----------------|
| `recovery_in_progress` | `pg_is_in_recovery()` | False (khi phải là replica) = CRITICAL | — |
| `replay_lag_seconds` | `now() - pg_last_xact_replay_timestamp()` | >60s | >300s |
| `streaming_active` | `pg_stat_wal_receiver` | State != 'streaming' = CRITICAL | — |
| `last_msg_receipt_time` | `pg_stat_wal_receiver` | >60s không nhận = CRITICAL | — |
| `received_lsn vs replayed_lsn` | `pg_stat_wal_receiver` | Gap lớn = WARNING | — |

#### Patroni specific (query qua REST API hoặc patronictl)
| Metric | Endpoint | Ngưỡng |
|--------|----------|--------|
| `cluster_state` | `GET /cluster` | != "running" = CRITICAL |
| `leader_node` | `GET /cluster` | None = CRITICAL |
| `timeline` | `GET /patroni` | Khác nhau giữa nodes = WARNING |
| `lag` per member | `GET /cluster` | >0 = WARNING |

### 4.4 MySQL Master-Slave Replication

#### Trên Master
| Metric | Query | Ngưỡng Warning | Ngưỡng Critical |
|--------|-------|----------------|-----------------|
| `connected_slaves` | `SHOW STATUS LIKE 'Rpl_semi_sync_master_clients'` | 0 (khi có slave) | — |
| `semi_sync_status` | `SHOW STATUS LIKE 'Rpl_semi_sync_master_status'` | OFF = WARNING | — |
| `binlog_enabled` | `SHOW VARIABLES LIKE 'log_bin'` | OFF = CRITICAL | — |
| `binlog_format` | `SHOW VARIABLES LIKE 'binlog_format'` | STATEMENT = WARNING | — |
| `gtid_mode` | `SHOW VARIABLES LIKE 'gtid_mode'` | OFF = INFO | — |
| `slave_count` | `SHOW SLAVE HOSTS` / `SHOW REPLICA HOSTS` | < expected | — |

#### Trên Slave/Replica
| Metric | Query | Ngưỡng Warning | Ngưỡng Critical |
|--------|-------|----------------|-----------------|
| `io_thread_running` | `SHOW REPLICA STATUS` | No = CRITICAL | — |
| `sql_thread_running` | `SHOW REPLICA STATUS` | No = CRITICAL | — |
| `seconds_behind_source` | `SHOW REPLICA STATUS` | >60 | >300 |
| `last_io_error` | `SHOW REPLICA STATUS` | Có = CRITICAL | — |
| `last_sql_error` | `SHOW REPLICA STATUS` | Có = CRITICAL | — |
| `relay_log_space_mb` | `SHOW REPLICA STATUS` | >10GB | >50GB |
| `exec_master_log_pos gap` | `SHOW REPLICA STATUS` | >100MB | >1GB |

### 4.5 MySQL Group Replication / InnoDB Cluster
| Metric | Query | Ngưỡng Warning | Ngưỡng Critical |
|--------|-------|----------------|-----------------|
| `group_replication_status` | `SELECT * FROM performance_schema.replication_group_members` | — | — |
| `member_state` per node | Same view | != ONLINE = WARNING | ERROR = CRITICAL |
| `member_role` | Same view | Không có PRIMARY = CRITICAL | — |
| `transactions_in_queue` | `performance_schema.replication_group_member_stats` | >1000 | >10000 |
| `transactions_certified` | Same view | — | — |
| `conflict_detection_retries` | Same view | >0 tăng đột biến | — |
| `flow_control_mode` | `SHOW VARIABLES LIKE 'group_replication_flow_control_mode'` | QUOTA = WARNING | — |

### 4.6 MariaDB Galera Cluster
| Metric | Query | Ngưỡng Warning | Ngưỡng Critical |
|--------|-------|----------------|-----------------|
| `wsrep_cluster_size` | `SHOW STATUS LIKE 'wsrep_cluster_size'` | < expected_node_count | 1 (split brain risk) |
| `wsrep_cluster_status` | `SHOW STATUS LIKE 'wsrep_cluster_status'` | — | != "Primary" |
| `wsrep_connected` | `SHOW STATUS LIKE 'wsrep_connected'` | — | OFF |
| `wsrep_ready` | `SHOW STATUS LIKE 'wsrep_ready'` | — | OFF |
| `wsrep_local_state_comment` | `SHOW STATUS LIKE 'wsrep_local_state_comment'` | "Donor/Desynced" | != "Synced" + != "Donor/Desynced" |
| `wsrep_flow_control_paused` | `SHOW STATUS LIKE 'wsrep_flow_control_paused'` | >0.05 | >0.25 |
| `wsrep_local_recv_queue_avg` | `SHOW STATUS LIKE 'wsrep_local_recv_queue_avg'` | >1 | >5 |
| `wsrep_local_send_queue_avg` | `SHOW STATUS LIKE 'wsrep_local_send_queue_avg'` | >1 | >5 |
| `wsrep_cert_deps_distance` | `SHOW STATUS LIKE 'wsrep_cert_deps_distance'` | — | — |
| `wsrep_last_committed` | `SHOW STATUS LIKE 'wsrep_last_committed'` | Lag giữa nodes >100 seqno | >1000 seqno |
| `wsrep_cluster_conf_id` | `SHOW STATUS LIKE 'wsrep_cluster_conf_id'` | Khác nhau giữa nodes | — |
| `gcomm_thread_state` | `SHOW STATUS LIKE 'wsrep_thread_count'` | — | — |

---

## 5. SSH Log Analysis — Bổ sung cho Cluster Topology

> Ngoài các log patterns đã định nghĩa ở Section 6 (alert log, error log, slow query log), cần thu thập thêm logs đặc thù cho từng cluster topology.

### 5.1 Oracle RAC — Additional Logs

#### Cluster Alert Log (CRS/Grid Infrastructure)
```bash
# CRS alert log — ghi lại cluster events
tail -n 1000 $ORACLE_BASE/diag/crs/{hostname}/crs/trace/alert.log

# ASM alert log (nếu dùng ASM)
tail -n 500 $ORACLE_BASE/diag/asm/+asm/{instance}/trace/alert_+ASM*.log
```

**Patterns cần detect trong CRS log:**

| Pattern | Mức độ | Ý nghĩa |
|---------|--------|---------|
| `CRS-2674` | CRITICAL | Start of resource failed |
| `CRS-2676` | WARNING | Start of resource succeeded (sau khi fail) |
| `CRS-5017` | CRITICAL | Resource failed, will be restarted |
| `CRS-2765` | CRITICAL | Resource became INTERMEDIATE |
| `CRS-1013` | CRITICAL | Network split detected |
| `CRS-1014` | CRITICAL | Voting disk inaccessible |
| `CSS-00013` | CRITICAL | Node eviction |
| `evict` | CRITICAL | Node bị evict khỏi cluster |
| `reboot` / `fencing` | CRITICAL | Node fencing |
| `CRSD started` | INFO | CRS daemon restart |

#### Oracle Redo Transport Log (Data Guard)
```bash
# Log transport errors trên primary
grep -i "error\|fail\|gap" $ORACLE_BASE/diag/rdbms/*/trace/drc*.log | tail -200
```

### 5.2 PostgreSQL Patroni Log
```bash
# Patroni daemon log
tail -n 1000 /var/log/patroni/patroni.log
# Hoặc
journalctl -u patroni -n 1000 --no-pager
```

**Patterns cần detect:**

| Pattern | Mức độ | Ý nghĩa |
|---------|--------|---------|
| `promoted self to leader` | INFO | Failover xảy ra |
| `demoted self from leader` | WARNING | Node từ bỏ leader role |
| `failover triggered` | WARNING | Failover được kích hoạt |
| `no leader` | CRITICAL | Cluster không có leader |
| `failed to acquire leader key` | WARNING | Election không thành công |
| `timeline diverged` | CRITICAL | Timeline không nhất quán |
| `DCS Not accessible` | CRITICAL | etcd/Consul không truy cập được |
| `switchover: demoting` | INFO | Planned switchover |

### 5.3 MySQL Group Replication Log
```bash
grep -i "group_replication\|GR\|MEMBER_STATE\|PRIMARY" /var/log/mysql/error.log | tail -500
```

**Patterns cần detect:**

| Pattern | Mức độ | Ý nghĩa |
|---------|--------|---------|
| `Group Replication plugin is not ready` | CRITICAL | GR stopped |
| `Member has left the group` | CRITICAL | Node left cluster |
| `Member was expelled from the group` | CRITICAL | Node bị expelled |
| `found on network` + new member | INFO | Node join group |
| `PRIMARY member` election | INFO | New primary elected |
| `transaction is not certified` | WARNING | Certification failure |
| `Fatal error during execution on the Applier module` | CRITICAL | Applier crash |

### 5.4 MariaDB Galera Log
```bash
# Galera/wsrep log từ error log
grep -i "wsrep\|galera\|SYNC\|SST\|IST\|flow" /var/log/mysql/error.log | tail -1000
```

**Patterns đặc thù:**

| Pattern | Mức độ | Ý nghĩa |
|---------|--------|---------|
| `WSREP: Node is not a cluster node` | CRITICAL | Node bị exclude |
| `WSREP: Failed to reach primary view` | CRITICAL | Mất kết nối cluster |
| `WSREP: SST in progress` | WARNING | Đang transfer state (normal nhưng ảnh hưởng perf) |
| `WSREP: IST receiver starting` | INFO | Incremental state transfer |
| `WSREP: SST request failed` | CRITICAL | SST thất bại |
| `WSREP: Inconsistency detected` | CRITICAL | Data inconsistency |
| `WSREP: gcs/src` error | CRITICAL | Group communication error |
| `WSREP: conflict resolution` nhiều lần | WARNING | Write conflicts |
| `flow control pause` percentage | WARNING | Throttling active |

---

## 6. Server Health Integration (Cluster-aware)

### 6.1 Collect OS metrics từ tất cả nodes song song

```python
async def collect_all_servers(cluster_input: DatabaseClusterInput) -> dict[str, ServerHealthReport]:
    """
    Thu thập OS metrics từ tất cả nodes trong cluster đồng thời.
    Tái dùng ServerCollector từ server-health-agent.
    """
    tasks = {}
    for node in cluster_input.nodes:
        host = node.host
        
        # Nếu đã có prefetched report → dùng luôn
        if host in cluster_input.prefetched_server_reports:
            tasks[host] = asyncio.coroutine(
                lambda h=host: cluster_input.prefetched_server_reports[h]
            )()
        else:
            # Chạy ServerCollector
            ssh = node.ssh_credentials_override or cluster_input.ssh_credentials
            if ssh:
                server_input = build_server_input(node, ssh)
                tasks[host] = ServerCollector(server_input).collect()
    
    results = await asyncio.gather(*tasks.values(), return_exceptions=True)
    return {
        host: result for host, result in zip(tasks.keys(), results)
        if not isinstance(result, Exception)
    }
```

### 6.2 Metrics đặc biệt quan trọng cho từng topology

#### Oracle RAC — OS metrics cần xem xét đặc biệt
| OS Metric | Ý nghĩa trong RAC |
|-----------|------------------|
| Network bandwidth và latency **giữa các nodes** | Interconnect chậm → gc wait tăng |
| Disk latency **trên shared storage** | Ảnh hưởng tất cả instances đồng thời |
| RAM trên từng node | Mỗi instance có SGA/PGA riêng |
| Sự không đồng đều tài nguyên giữa nodes | Load imbalance |

#### Data Guard — OS metrics cần xem xét
| OS Metric | Ý nghĩa trong DG |
|-----------|-----------------|
| Network bandwidth Primary→Standby | Redo transport capacity |
| Disk write latency trên Standby | Apply rate limitation |
| System clock drift giữa Primary và Standby | Timestamp consistency |

#### Galera — OS metrics cần xem xét
| OS Metric | Ý nghĩa trong Galera |
|-----------|---------------------|
| Network latency giữa các nodes | Certification latency → flow control |
| Network bandwidth | Write-set transfer capacity |
| RAM availability | Buffer pool size ảnh hưởng donating node |

### 6.3 Cross-node OS correlation

```python
def detect_cross_node_os_patterns(
    server_reports: dict[str, ServerHealthReport],
    topology: TopologyType,
) -> list[CrossNodeCorrelation]:
    """Tìm patterns OS giống nhau trên nhiều nodes"""
    correlations = []
    
    # Pattern 1: Tất cả nodes cùng CPU/RAM spike → storage-level issue hoặc global batch
    cpu_spikes = [h for h, r in server_reports.items() if r.current_metrics.cpu_usage_percent > 80]
    if len(cpu_spikes) == len(server_reports) and len(cpu_spikes) > 1:
        correlations.append(CrossNodeCorrelation(
            pattern="all_nodes_cpu_spike",
            affected_nodes=cpu_spikes,
            explanation="Tất cả nodes đồng thời tăng CPU — khả năng là shared storage I/O, "
                       "global batch job, hoặc network broadcast storm",
            likely_cause="shared_resource_contention",
        ))
    
    # Pattern 2: Chỉ một node có vấn đề RAM → node-specific issue
    ram_issues = [h for h, r in server_reports.items() if r.current_metrics.ram_used_percent > 90]
    if 0 < len(ram_issues) < len(server_reports):
        correlations.append(CrossNodeCorrelation(
            pattern="single_node_ram_issue",
            affected_nodes=ram_issues,
            explanation="Chỉ một số nodes thiếu RAM → vấn đề đặc thù của node, "
                       "không phải cluster-wide issue",
            likely_cause="node_specific_memory_leak",
        ))
    
    # Pattern 3: Galera — node có recv_queue cao + OS bận → node đang bị overwhelmed
    # ...
    
    return correlations
```

---

## 7. Luồng xử lý Agent — Cluster Mode

### 7.1 LangGraph Graph

```
START
  │
  ▼
[detect_topology]
  │  Auto-detect role của từng node nếu input là UNKNOWN
  │  Verify: số nodes thực tế có khớp expected_node_count không?
  │
  ▼
[collect_all_parallel]   ← TẤT CẢ NODES × BA KÊNH, tất cả đồng thời
  │
  │  Với N nodes, chạy asyncio.gather của:
  │  ├── node_1: [db_query, ssh_log, server_os]
  │  ├── node_2: [db_query, ssh_log, server_os]
  │  └── node_N: [db_query, ssh_log, server_os]
  │  (Semaphore giới hạn tổng concurrent connections)
  │
  ├──(tất cả nodes unreachable)──► END (CLUSTER_DOWN)
  │
  ▼
[analyze_per_node]        ← Phân tích từng node độc lập song song
  │  ├── threshold check (DB metrics)
  │  ├── log pattern matching
  │  └── OS↔DB correlation per node
  │
  ▼
[analyze_topology]        ← Phân tích đặc thù topology
  │  ├── RAC: interconnect health, instance balance, voting disk
  │  ├── DG: apply lag, transport lag, protection mode adequacy
  │  ├── Streaming: replica lag, inactive slots, sync replica count
  │  ├── Master-Slave: IO/SQL thread, seconds_behind_source
  │  ├── Group Replication: member states, primary election health
  │  └── Galera: cluster size, quorum, flow control, split-brain check
  │
  ▼
[analyze_cluster_health]  ← Tổng hợp health của cả cluster
  │  ├── Detect cross-node OS patterns
  │  ├── Classify cluster status (HEALTHY/DEGRADED/CRITICAL/SPLIT_BRAIN/DOWN)
  │  └── Identify cluster-level issues (không chỉ node-level)
  │
  ▼
[analyze_trends]          Phân tích lịch sử (nếu có)
  │
  ▼
[llm_reasoning]           Gọi Claude API — system prompt topology-aware
  │  Input: per-node metrics + topology analysis + cross-node correlations
  │  Output: cluster health assessment + recommendations phân tầng
  │
  ▼
[build_cluster_report]    Tổng hợp DatabaseClusterHealthReport
  │
  ▼
END
```

### 7.2 Concurrency Control

```python
# Semaphore để kiểm soát tổng số concurrent SSH/DB connections
MAX_CONCURRENT_DB_CONNECTIONS = 20
MAX_CONCURRENT_SSH_CONNECTIONS = 20

# Với cluster 3 nodes × 3 kênh = 9 connections đồng thời → trong giới hạn
# Với 10 clusters × 3 nodes × 3 kênh = 90 connections → cần semaphore

db_semaphore  = asyncio.Semaphore(MAX_CONCURRENT_DB_CONNECTIONS)
ssh_semaphore = asyncio.Semaphore(MAX_CONCURRENT_SSH_CONNECTIONS)
```

---

## 8. AgentState

```python
class DBClusterAgentState(TypedDict):
    # Input
    cluster_input: DatabaseClusterInput
    
    # ── Per-node collected data ────────────────────────────────────
    # key = node host
    node_db_metrics:    dict[str, DBCurrentMetrics]
    node_log_analysis:  dict[str, DBLogAnalysis]
    node_server_reports: dict[str, ServerHealthReport]
    node_collection_errors: dict[str, list[str]]
    
    # ── Detected topology info ─────────────────────────────────────
    detected_roles:     dict[str, str]       # host → detected role
    role_mismatches:    list[str]            # hosts với role mismatch
    missing_nodes:      list[str]            # nodes không connect được
    unexpected_nodes:   list[str]            # nodes không có trong input nhưng thấy trong cluster
    
    # ── Per-node analysis ─────────────────────────────────────────
    node_issues:        dict[str, list[Issue]]
    node_os_correlations: dict[str, list[OSDBCorrelation]]
    node_health_scores: dict[str, int]
    
    # ── Cluster-level analysis ─────────────────────────────────────
    topology_analysis:  TopologyAnalysis | None
    cluster_issues:     list[ClusterIssue]
    cross_node_correlations: list[CrossNodeCorrelation]
    replication_health: ReplicationHealth | None
    trend_analysis:     DBTrendAnalysis | None
    
    # ── LLM output ─────────────────────────────────────────────────
    llm_analysis:       str
    recommendations:    list[Recommendation]
    cluster_status:     ClusterStatus
    cluster_health_score: int
    
    # ── Final ───────────────────────────────────────────────────────
    report:             DatabaseClusterHealthReport | None
    
    # Control
    retry_count:        int
    error:              str | None
```

---

## 9. LLM Prompts — Topology-aware

```python
# System prompt bổ sung context về topology
TOPOLOGY_CONTEXT = {
    TopologyType.ORACLE_RAC: """
Đây là Oracle RAC cluster — TẤT CẢ instances đều active và phục vụ traffic đồng thời.
- Vấn đề interconnect ảnh hưởng đến TOÀN BỘ cluster
- Mỗi instance có SGA/PGA riêng nhưng chia sẻ shared storage
- Global Cache (gc wait events) là chỉ số sức khỏe interconnect quan trọng nhất
- Node mất kết nối sẽ bị evict — CRS tự restart instance
- Khi đề xuất action: phải chỉ rõ thực hiện trên node nào hay toàn cluster
""",

    TopologyType.ORACLE_DATAGUARD: """
Đây là Oracle Data Guard — Primary phục vụ write, Standby chỉ apply redo.
- Apply lag là metric quan trọng nhất — RPO phụ thuộc vào lag này
- Physical Standby: apply redo trực tiếp, mount hoặc open read-only
- Logical Standby: apply SQL, open read-write nhưng không phải tất cả object types
- Protection mode ảnh hưởng đến availability vs durability tradeoff
- KHÔNG restart/touch standby mà không kiểm tra protection mode
""",

    TopologyType.PG_STREAMING: """
Đây là PostgreSQL Streaming Replication.
- Primary ghi WAL, replicas apply WAL liên tục
- Synchronous replica: primary chờ replica confirm trước khi commit
- Inactive replication slots GIỮ WAL → disk có thể đầy nhanh
- Replica có thể lag do: disk chậm, CPU bận, network latency
- KHÔNG promote replica khi chưa biết trạng thái primary
""",

    TopologyType.MARIADB_GALERA: """
Đây là MariaDB Galera Cluster — multi-master synchronous replication.
- TẤT CẢ nodes đều có thể nhận write
- Certification-based conflict detection: writes certified trước khi commit
- Flow control: khi một node chậm, cả cluster bị throttle
- Split-brain CỰC KỲ NGUY HIỂM — hai nhóm tự coi mình là Primary
- Cluster size < (expected/2 + 1) → mất quorum → cluster dừng hoạt động
- Khi đề xuất restart node: PHẢI tính quorum impact
""",

    TopologyType.MYSQL_MASTER_SLAVE: """
Đây là MySQL Master-Slave replication.
- Chỉ Master nhận write, Slaves chỉ read
- Async replication: master không đợi slave confirm → replication lag có thể lớn
- SQL thread error: slave dừng apply → lag tăng không giới hạn
- Khi promote slave thành master: PHẢI kiểm tra GTID consistency trước
- Semisync: cải thiện durability nhưng tăng write latency
""",

    TopologyType.MYSQL_GROUP_REPLICATION: """
Đây là MySQL Group Replication / InnoDB Cluster.
- Single-primary hoặc multi-primary mode
- Paxos-based consensus: cần majority online (2/3, 3/5...)
- Conflict detection: tương tự Galera nhưng khác implementation
- Transactions_in_queue cao → processing lag → flow control
- Primary election tự động khi primary fail
""",
}

# User prompt template — cluster-aware
CLUSTER_USER_PROMPT_TEMPLATE = """
## Cluster Information
- Tên: {cluster_name}
- Loại: {db_type} | Topology: {topology}
- Môi trường: {environment}
- Nodes: {total_nodes} (expected: {expected_nodes})
- Missing nodes: {missing_nodes}

## Cluster-level Issues Detected
{cluster_issues_summary}

## Replication / Cluster State
{replication_summary}

## Per-Node Summary
{per_node_summary}

## Cross-node Correlations
{cross_node_correlations}

## OS↔DB Correlations (per node)
{os_db_correlations}

## Topology-specific Metrics
{topology_metrics_summary}

---
Phân tích toàn diện và trả về JSON:
{{
  "cluster_health_score": 0-100,
  "cluster_status": "HEALTHY|DEGRADED|CRITICAL|SPLIT_BRAIN|PARTIAL_DOWN|DOWN",
  "data_loss_risk": true/false,
  "service_impact": "mô tả ảnh hưởng dịch vụ",
  "root_cause_summary": "phân tích root cause chính",
  "cluster_issues": [...],
  "per_node_additional_issues": {{"host": [...]}},
  "recommendations": [...],    // scope: CLUSTER|NODE|OS, target_node nếu cần
  "summary_vi": "tóm tắt tiếng Việt"
}}
"""
```

---

## 10. Cấu trúc thư mục

```
database-health-agent/
├── README.md
├── pyproject.toml
├── .env.example
│
├── src/
│   └── db_agent/
│       ├── __init__.py
│       │
│       ├── connectors/              # DB connections
│       │   ├── base.py
│       │   ├── oracle.py
│       │   ├── postgresql.py
│       │   ├── mysql.py
│       │   └── mariadb.py
│       │
│       ├── collectors/              # DB query collectors
│       │   ├── base.py
│       │   ├── oracle_queries.py    # Standalone + RAC (GV$ views) + DG
│       │   ├── postgresql_queries.py # Standalone + Streaming + Patroni
│       │   ├── mysql_queries.py     # Standalone + Master-Slave + Group Replication
│       │   └── mariadb_queries.py   # Standalone + Galera
│       │
│       ├── log_collectors/          # SSH log analysis
│       │   ├── ssh_client.py
│       │   ├── base.py
│       │   ├── log_detector.py
│       │   ├── oracle_log.py        # Alert log + CRS log + DG transport log
│       │   ├── postgresql_log.py    # PG log + Patroni log
│       │   ├── mysql_log.py         # Error log + slow log + Group Repl log
│       │   └── mariadb_log.py       # Error log + Galera log
│       │
│       ├── server_collector/        # Tái dùng Server Agent
│       │   └── adapter.py
│       │
│       ├── topology/                # Topology detection & analysis ← MỚI
│       │   ├── __init__.py
│       │   ├── detector.py          # Auto-detect role của từng node
│       │   ├── oracle_rac.py        # RAC-specific analysis
│       │   ├── oracle_dg.py         # Data Guard analysis
│       │   ├── pg_replication.py    # PG Streaming + Patroni analysis
│       │   ├── mysql_replication.py # Master-Slave + Group Replication
│       │   └── galera.py            # Galera Cluster analysis
│       │
│       ├── analyzer/
│       │   ├── thresholds.py        # Per DB-type thresholds
│       │   ├── log_patterns.py      # Log regex patterns
│       │   ├── correlation.py       # OS↔DB + cross-node correlations
│       │   ├── cluster_analyzer.py  # Cluster-level health aggregation ← MỚI
│       │   └── trend.py
│       │
│       ├── agent/
│       │   ├── state.py             # DBClusterAgentState
│       │   ├── tools.py
│       │   ├── prompts.py           # Topology-aware prompts
│       │   └── graph.py             # Cluster-aware LangGraph
│       │
│       ├── models/
│       │   ├── input.py             # DatabaseClusterInput, NodeInput, Credentials
│       │   ├── topology_models.py   # OracleRACAnalysis, GaleraAnalysis, ...
│       │   ├── metrics.py           # DBCurrentMetrics
│       │   ├── log_models.py        # DBLogAnalysis
│       │   ├── correlation.py       # OSDBCorrelation, CrossNodeCorrelation
│       │   └── output.py            # DatabaseClusterHealthReport
│       │
│       └── main.py
│
├── tests/
│   ├── unit/
│   │   ├── test_topology_detector.py
│   │   ├── test_rac_analyzer.py
│   │   ├── test_dg_analyzer.py
│   │   ├── test_galera_analyzer.py
│   │   ├── test_pg_replication.py
│   │   ├── test_mysql_replication.py
│   │   ├── test_cluster_analyzer.py
│   │   └── test_correlation.py
│   └── fixtures/
│       ├── mock_oracle_rac.py
│       ├── mock_oracle_dg.py
│       ├── mock_pg_streaming.py
│       ├── mock_mysql_master_slave.py
│       ├── mock_galera.py
│       └── mock_server_reports.py
│
└── examples/
    ├── check_oracle_rac.py
    ├── check_oracle_rac_dg.py
    ├── check_pg_streaming.py
    ├── check_mysql_master_slave.py
    ├── check_galera.py
    └── check_multiple_clusters.py   # Check nhiều clusters song song
```

---

## 11. Stack công nghệ

```toml
[project]
name = "database-health-agent"
version = "0.1.0"
requires-python = ">=3.11"

dependencies = [
    # Core
    "pydantic>=2.7",
    "python-dotenv>=1.0",

    # Database drivers
    "asyncpg>=0.29",              # PostgreSQL
    "aiomysql>=0.2",              # MySQL & MariaDB
    "oracledb>=2.3",              # Oracle (Thin mode, không cần Oracle Client)

    # SSH
    "asyncssh>=2.14",             # Async SSH — log collection + server OS

    # Patroni REST API (PostgreSQL HA)
    "httpx>=0.27",                # Async HTTP cho Patroni API calls

    # Agent framework
    "langgraph>=0.2",
    "langchain-anthropic>=0.2",
    "anthropic>=0.30",

    # Async
    "anyio>=4.4",

    # Data processing
    "numpy>=1.26",
    "pandas>=2.2",

    # Logging & CLI
    "structlog>=24.2",
    "typer>=0.12",
    "rich>=13.7",

    # Reuse Server Agent
    "server-health-agent>=0.1.0", # Internal package
]
```

---

## 12. Xử lý lỗi & Edge Cases — Cluster-specific

| Tình huống | Xử lý |
|-----------|--------|
| **Node trong cluster không kết nối được** | Ghi node là UNREACHABLE, tiếp tục check nodes khác. Phân tích cluster với thông tin còn lại |
| **Role mismatch** (input Primary nhưng thực tế là Replica) | WARNING "role_mismatch", ghi rõ cả role input lẫn role detected. LLM phân tích ý nghĩa |
| **Missing node** (cluster có 3 nodes nhưng chỉ thấy 2) | CRITICAL cluster issue: "Node X không kết nối được — cluster đang chạy thiếu node" |
| **Oracle RAC: một instance down** | CRITICAL nếu chỉ còn 1 instance. WARNING nếu vẫn còn đủ quorum |
| **Oracle DG: standby không apply** | CRITICAL nếu MRP process stopped. Kiểm tra apply lag và error |
| **PG Streaming: inactive replication slot** | CRITICAL — WAL tích lũy có thể làm đầy disk. Đề xuất drop slot nếu replica đã dead |
| **Galera: cluster_size < expected** | CRITICAL. Nếu cluster_size = 1 → split brain risk cao |
| **Galera: wsrep_cluster_status = "Non-Primary"** | CRITICAL — node này không thuộc Primary Component |
| **Galera: split brain** (2 nhóm đều cho là Primary) | CRITICAL, `data_loss_risk = True`. Đề xuất dừng writes ngay |
| **MySQL: SQL thread stopped** | CRITICAL — slave không apply. Kiểm tra last_sql_error |
| **MySQL: Master-Master circular replication loop** | Detect qua server_id comparison, WARNING |
| **Group Replication: không có PRIMARY** | CRITICAL — cluster mất quorum hoặc election đang diễn ra |
| **All nodes same CPU spike** | CrossNodeCorrelation: shared storage/network issue |
| **LLM timeout với nhiều nodes** | Retry với summary ngắn hơn. Fallback: threshold-only analysis |
| **Topology không detect được** | Warning, xử lý như standalone, nêu rõ trong report |

---

## 13. Health Score Calculation — Cluster-aware

```
cluster_health_score = weighted_average(node_scores) × cluster_penalty

node_score = (db_score × 0.50) + (server_score × 0.30) + (log_score × 0.20)

cluster_penalty:
  - Tất cả nodes healthy:              × 1.0  (không penalty)
  - Có node WARNING:                   × 0.9
  - Có node CRITICAL:                  × 0.7
  - Có node UNREACHABLE:               × 0.6
  - Replication lag WARNING:           × 0.85
  - Replication BROKEN:                × 0.5
  - Missing node:                      × 0.6
  - Split brain detected:              × 0.1  (luôn CRITICAL)
  - Data loss risk:                    × 0.3

Cluster status từ score:
  80-100  → HEALTHY
  60-79   → DEGRADED
  40-59   → CRITICAL
  0-39    → CRITICAL (hoặc SPLIT_BRAIN/PARTIAL_DOWN/DOWN tùy topology analysis)
```

---

## 14. Output mẫu — Oracle RAC + Data Guard

```
╔══════════════════════════════════════════════════════════════════════╗
║  DATABASE CLUSTER HEALTH REPORT                                      ║
║  PROD-CORE-RAC-DG | Oracle 19c RAC + Data Guard                     ║
║  2025-05-20 14:45:22 | Duration: 28.3s (6 nodes checked)            ║
╠══════════════════════════════════════════════════════════════════════╣
║  CLUSTER STATUS: 🔴 CRITICAL | HEALTH SCORE: 41/100                 ║
║  DATA LOSS RISK: ⚠️  YES — Standby lag 8 phút, DG transport stopped ║
╠══════════════════════════════════════════════════════════════════════╣
║  🏗️  TOPOLOGY OVERVIEW                                               ║
║  ─────────────────────────────────────────────────────────────────   ║
║  RAC Primary (DC1)                                                    ║
║  ├── CORE1 @ 10.1.2.100  ✅ OPEN | Sessions: 245 | CPU: 67%          ║
║  └── CORE2 @ 10.1.2.101  ✅ OPEN | Sessions: 198 | CPU: 71%          ║
║                                                                       ║
║  Data Guard Standby (DC2)                                             ║
║  └── CORE_STB @ 10.1.3.100  🔴 CRITICAL                             ║
║      MRP Process: STOPPED ← apply bị dừng                           ║
║      Apply lag: 8 phút 23 giây (ngưỡng: >5 phút)                   ║
║      Last error: ORA-01578 block corruption on standby               ║
╠══════════════════════════════════════════════════════════════════════╣
║  🔗 CLUSTER-LEVEL ISSUES                                             ║
║  ─────────────────────────────────────────────────────────────────   ║
║  🔴 [CRITICAL] Data Guard apply bị dừng — RPO đang tăng             ║
║     MRP stopped tại 10.1.3.100. Error: ORA-01578 block corruption   ║
║     Apply lag: 8m23s và đang tăng → ĐÂY LÀ ƯU TIÊN SỐ 1           ║
║                                                                       ║
║  🟡 [WARNING]  RAC Interconnect latency tăng                         ║
║     gc cr block receive time: 3.2ms (ngưỡng >1ms)                  ║
║     Ảnh hưởng nhỏ đến performance hiện tại                          ║
╠══════════════════════════════════════════════════════════════════════╣
║  🖥️  SERVER OS — Cross-node pattern                                  ║
║  ─────────────────────────────────────────────────────────────────   ║
║  CORE1 & CORE2: CPU 67-71% (bình thường cho giờ cao điểm)           ║
║  CORE_STB: Disk I/O await 145ms 🔴 — khớp với apply error           ║
║                                                                       ║
║  🔗 Correlation: Disk I/O latency cao ở Standby → MRP process        ║
║     không thể apply redo nhanh → apply bị timeout → stopped         ║
║     → ROOT CAUSE: Storage issue tại DC2, không phải DB config        ║
╠══════════════════════════════════════════════════════════════════════╣
║  ĐỀ XUẤT XỬ LÝ (cần human approve — theo thứ tự ưu tiên)           ║
║  ─────────────────────────────────────────────────────────────────   ║
║  [1] 🔴 SA [OS/CLUSTER] — Kiểm tra storage DC2 NGAY                 ║
║      OS cmd: iostat -dx 1 10 (trên CORE_STB)                        ║
║      Xác nhận disk array vấn đề trước khi restart MRP               ║
║                                                                       ║
║  [2] 🔴 DBA [REPLICATION] — Điều tra ORA-01578 trên Standby         ║
║      SQL: SELECT * FROM V$DATABASE_BLOCK_CORRUPTION;                 ║
║      Nếu corruption nhỏ: RMAN block recovery                        ║
║      Nếu corruption lớn: cần re-sync standby (RMAN duplicate)       ║
║                                                                       ║
║  [3] 🟡 DBA [REPLICATION] — Restart MRP SAU KHI fix storage         ║
║      SQL: ALTER DATABASE RECOVER MANAGED STANDBY DATABASE USING      ║
║           CURRENT LOGFILE DISCONNECT FROM SESSION;                   ║
║      ⚠️  KHÔNG restart MRP trước khi fix storage — sẽ fail lại      ║
║                                                                       ║
║  [4] 🟡 DBA [CLUSTER] — Investigate RAC interconnect latency         ║
║      Không urgent, schedule trong tuần                               ║
╚══════════════════════════════════════════════════════════════════════╝
```

---

## 15. Tích hợp vào Orchestrator (Phase 3)

```python
# Orchestrator gọi DB Agent như một tool cluster-aware
db_agent_tool = Tool(
    name="check_database_cluster_health",
    description="""Kiểm tra sức khỏe toàn bộ database cluster.
    Hỗ trợ: Oracle Standalone/RAC/DataGuard/RAC+DG,
            PostgreSQL Standalone/Streaming Replication/Patroni,
            MySQL Standalone/Master-Slave/Group Replication/InnoDB Cluster,
            MariaDB Standalone/Master-Slave/Galera Cluster.
    Nhận DatabaseClusterInput mô tả tất cả nodes.
    Trả về DatabaseClusterHealthReport với cluster-level analysis.""",
    func=db_cluster_agent.check,
    args_schema=DatabaseClusterInput,
)

# Orchestrator có thể truyền server reports đã có sẵn để tránh SSH lại
cluster_input = DatabaseClusterInput(
    ...,
    prefetched_server_reports={
        "10.1.2.100": server_agent_result_node1,
        "10.1.2.101": server_agent_result_node2,
    }
)
```

---

*Tài liệu này đủ để implement Database Health Check Agent với đầy đủ topology support: Oracle RAC/DataGuard, PostgreSQL Streaming Replication/Patroni, MySQL Master-Slave/Group Replication, MariaDB Galera Cluster. Ba kênh dữ liệu song song: DB queries + SSH log + Server OS health. LLM phân tích topology-aware và phát hiện correlation xuyên tầng.*
