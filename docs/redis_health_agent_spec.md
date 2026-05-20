# Redis Health Check Agent — Telco AIOps
> Tài liệu đặc tả kỹ thuật chi tiết cho Claude Code  
> Topology: Standalone · Master-Slave · Sentinel · Cluster · Redis Enterprise  
> Nguồn dữ liệu: **Redis commands (INFO/CONFIG/CLUSTER)** + **SSH log analysis** + **Server OS health** (tái dùng Server Agent)

---

## 1. Tổng quan

### 1.1 Bối cảnh

Agent này là **Agent thứ 4** trong hệ sinh thái multi-agent AIOps Telco. Redis trong Telco đóng vai trò **cache tốc độ cao và session store** — lưu trữ session data viễn thông, rate limiting, subscriber profiles, OTP codes, leaderboard charging. Đặc điểm quan trọng: Redis hoàn toàn **in-memory** — mọi vấn đề về memory đều ảnh hưởng trực tiếp và ngay lập tức đến hoạt động.

Redis trong Telco thường triển khai theo một trong các topology: Sentinel (HA với auto-failover), Redis Cluster (sharding + HA), hoặc Master-Slave đơn giản. Mỗi topology có đặc thù riêng về metrics và failure modes.

### 1.2 Topology được hỗ trợ

| Topology | Mô tả |
|----------|-------|
| **Standalone** | 1 Redis instance, dùng cho dev/test hoặc cache không critical |
| **Master-Slave (Replication)** | 1 master + N replicas, read scaling |
| **Sentinel** | Master-Slave + Sentinel nodes cho auto-failover |
| **Redis Cluster** | Sharding tự động trên N master nodes, mỗi master có replica |
| **Redis Enterprise** | Redis enterprise với module và clustering nâng cao |
| **Twemproxy/Envoy Proxy** | Proxy layer phía trước Redis instances |

### 1.3 Đặc thù Redis cần lưu ý

- **Hoàn toàn in-memory** → memory là tài nguyên số một, cần monitor cực kỹ
- **Single-threaded** (trên Redis 6 có I/O threads nhưng command processing vẫn single) → một slow command block toàn bộ
- **Eviction policy** → khi memory đầy, Redis tự evict keys → data loss nếu không kiểm soát
- **Fork for persistence** → RDB snapshot/AOF rewrite fork → memory spike 2× lúc fork
- **Keyspace notification** → cần bật mới lấy được expired/evicted key events

---

## 2. Input

```python
class RedisClusterInput(BaseModel):
    topology: RedisTopologyType
    cluster_name: str                    # VD: "PROD-SESSION-REDIS"
    environment: Literal["production", "staging", "development"] = "production"

    # Redis nodes
    nodes: list[RedisNodeInput]
    expected_master_count: int | None = None
    expected_replica_count: int | None = None

    # Sentinel nodes (nếu dùng Sentinel topology)
    sentinel_nodes: list[SentinelNodeInput] | None = None
    sentinel_master_name: str | None = None  # VD: "mymaster"

    # Credentials
    redis_password: str | None = None       # AUTH password (nếu có)
    redis_tls: RedisTLSConfig | None = None # TLS config (nếu dùng TLS)
    ssh_credentials: SSHCredentials | None = None

    # Prefetched từ Orchestrator
    prefetched_server_reports: dict[str, ServerHealthReport] = {}

    # Monitor đặc biệt
    critical_keyspaces: list[str] | None = None  # VD: ["session:*", "rate:*"]
    alert_on_eviction: bool = True
    max_memory_usage_warning: float = 0.75       # 75%
    max_memory_usage_critical: float = 0.90      # 90%

    # Historical
    historical_metrics: RedisHistoricalMetrics | None = None


class RedisTopologyType(str, Enum):
    STANDALONE          = "standalone"
    MASTER_SLAVE        = "master_slave"
    SENTINEL            = "sentinel"
    REDIS_CLUSTER       = "redis_cluster"
    REDIS_ENTERPRISE    = "redis_enterprise"


class RedisNodeRole(str, Enum):
    MASTER              = "master"
    SLAVE               = "slave"           # Replica của master
    SENTINEL            = "sentinel"
    CLUSTER_MASTER      = "cluster_master"  # Shard master trong Redis Cluster
    CLUSTER_SLAVE       = "cluster_slave"   # Replica trong Redis Cluster
    UNKNOWN             = "unknown"         # Agent tự detect


class RedisNodeInput(BaseModel):
    host: str
    port: int = 6379
    role: RedisNodeRole = RedisNodeRole.UNKNOWN
    node_name: str | None = None
    datacenter: str | None = None

    # Redis Cluster: node biết slot range của nó
    slot_range_start: int | None = None     # 0-16383
    slot_range_end: int | None = None

    # Override per-node nếu cần
    password_override: str | None = None
    ssh_credentials_override: SSHCredentials | None = None


class SentinelNodeInput(BaseModel):
    host: str
    port: int = 26379
    node_name: str | None = None
    ssh_credentials_override: SSHCredentials | None = None


class RedisTLSConfig(BaseModel):
    ssl: bool = True
    ssl_certfile: str | None = None
    ssl_keyfile: str | None = None
    ssl_ca_certs: str | None = None
    ssl_check_hostname: bool = True


class SSHCredentials(BaseModel):
    username: str
    password: str | None = None
    ssh_key_path: str | None = None
    ssh_port: int = 22
    connect_timeout: int = 10
    command_timeout: int = 30
    redis_log_path: str | None = None    # Override: /var/log/redis/redis-server.log
    sentinel_log_path: str | None = None


class RedisHistoricalMetrics(BaseModel):
    memory_used_bytes: list[tuple[datetime, int]] | None = None
    ops_per_sec: list[tuple[datetime, float]] | None = None
    hit_rate: list[tuple[datetime, float]] | None = None
    evicted_keys_per_sec: list[tuple[datetime, float]] | None = None
    connected_clients: list[tuple[datetime, int]] | None = None
    replication_lag_bytes: dict[str, list[tuple[datetime, int]]] | None = None
```

### 2.1 Ví dụ Input theo topology

#### Redis Sentinel (1 Master + 2 Replicas + 3 Sentinels)
```python
RedisClusterInput(
    topology=RedisTopologyType.SENTINEL,
    cluster_name="PROD-SESSION-SENTINEL",
    sentinel_master_name="session-master",
    nodes=[
        RedisNodeInput(host="10.1.5.100", role=RedisNodeRole.MASTER,
                       node_name="redis-master"),
        RedisNodeInput(host="10.1.5.101", role=RedisNodeRole.SLAVE,
                       node_name="redis-slave-01"),
        RedisNodeInput(host="10.1.5.102", role=RedisNodeRole.SLAVE,
                       node_name="redis-slave-02"),
    ],
    sentinel_nodes=[
        SentinelNodeInput(host="10.1.5.110", node_name="sentinel-01"),
        SentinelNodeInput(host="10.1.5.111", node_name="sentinel-02"),
        SentinelNodeInput(host="10.1.5.112", node_name="sentinel-03"),
    ],
    redis_password="secret",
    ssh_credentials=SSHCredentials(username="monitoring-agent",
                                   ssh_key_path="/home/user/.ssh/monitoring_key"),
    critical_keyspaces=["session:*", "otp:*"],
)
```

#### Redis Cluster (6 nodes: 3 masters + 3 replicas)
```python
RedisClusterInput(
    topology=RedisTopologyType.REDIS_CLUSTER,
    cluster_name="PROD-CACHE-CLUSTER",
    expected_master_count=3,
    expected_replica_count=3,
    nodes=[
        RedisNodeInput(host="10.1.5.200", port=7000, role=RedisNodeRole.CLUSTER_MASTER,
                       slot_range_start=0, slot_range_end=5460),
        RedisNodeInput(host="10.1.5.201", port=7001, role=RedisNodeRole.CLUSTER_MASTER,
                       slot_range_start=5461, slot_range_end=10922),
        RedisNodeInput(host="10.1.5.202", port=7002, role=RedisNodeRole.CLUSTER_MASTER,
                       slot_range_start=10923, slot_range_end=16383),
        RedisNodeInput(host="10.1.5.203", port=7003, role=RedisNodeRole.CLUSTER_SLAVE),
        RedisNodeInput(host="10.1.5.204", port=7004, role=RedisNodeRole.CLUSTER_SLAVE),
        RedisNodeInput(host="10.1.5.205", port=7005, role=RedisNodeRole.CLUSTER_SLAVE),
    ],
    redis_password="secret",
    ssh_credentials=SSHCredentials(username="monitoring-agent",
                                   ssh_key_path="/home/user/.ssh/monitoring_key"),
)
```

---

## 3. Output

```python
class RedisClusterHealthReport(BaseModel):
    cluster_name: str
    topology: str
    environment: str
    check_timestamp: datetime
    check_duration_seconds: float
    redis_version: str | None

    # Cluster level
    cluster_status: RedisClusterStatus
    cluster_health_score: int

    cluster_issues: list[ClusterIssue]

    # Per-node
    node_reports: list[RedisNodeReport]

    # Sentinel (nếu có)
    sentinel_report: SentinelReport | None

    # Memory — quan trọng nhất với Redis
    memory_analysis: ClusterMemoryAnalysis

    # Performance
    performance_analysis: RedisPerformanceAnalysis

    # Persistence (RDB/AOF)
    persistence_analysis: RedisPersistenceAnalysis

    # Replication
    replication_health: RedisReplicationHealth

    # Topology-specific
    topology_analysis: RedisTopologyAnalysis

    # Correlations
    os_redis_correlations: list[OSRedisCorrelation]
    cross_node_correlations: list[CrossNodeCorrelation]

    recommendations: list[Recommendation]
    llm_analysis_summary: str
    collection_errors: dict[str, list[str]]


class RedisClusterStatus(BaseModel):
    status: Literal["HEALTHY", "DEGRADED", "CRITICAL", "PARTIAL_DOWN", "DOWN", "SPLIT_BRAIN"]
    online_masters: int
    online_replicas: int
    cluster_slots_ok: int | None          # Redis Cluster: 16384 = all OK
    cluster_slots_fail: int | None
    cluster_state: str | None             # "ok" | "fail" (Redis Cluster)
    data_loss_risk: bool
    sentinel_quorum_ok: bool | None       # None nếu không dùng Sentinel


class RedisNodeReport(BaseModel):
    host: str
    port: int
    node_name: str | None
    role: str                             # Detected role
    role_mismatch: bool

    node_status: Literal["ONLINE", "OFFLINE", "UNREACHABLE", "LOADING"]
    node_health_score: int

    redis_metrics: RedisNodeMetrics | None
    log_analysis: RedisLogAnalysis | None
    server_report: ServerHealthReport | None

    issues: list[Issue]
    os_correlations: list[OSRedisCorrelation]


class ClusterMemoryAnalysis(BaseModel):
    """Memory là tài nguyên số một của Redis"""
    total_memory_across_cluster_mb: float
    used_memory_total_mb: float
    used_memory_percent: float
    nodes_above_warning: list[str]
    nodes_above_critical: list[str]
    eviction_policy_per_node: dict[str, str]
    total_evicted_keys: int
    eviction_rate_per_sec: float
    memory_fragmentation_issues: list[str]  # Nodes có fragmentation cao


class RedisPerformanceAnalysis(BaseModel):
    total_ops_per_sec: float
    hit_rate_cluster: float              # Tính từ all nodes
    avg_latency_ms: float
    nodes_with_slow_commands: list[str]
    blocked_clients_total: int
    connected_clients_total: int


class RedisPersistenceAnalysis(BaseModel):
    rdb_status_per_node: dict[str, str]  # "ok" | "failed" | "disabled"
    aof_status_per_node: dict[str, str]
    last_save_age_seconds: dict[str, float]  # host → seconds since last save
    pending_aof_rewrites: list[str]         # Nodes đang rewrite AOF
    persistence_issues: list[str]
```

---

## 4. Metrics cần thu thập

### 4.1 Phương thức thu thập

```python
# Redis expose metrics qua commands — không cần agent riêng
# Dùng redis-py (async) để connect và chạy commands

import redis.asyncio as aioredis

client = await aioredis.from_url(
    f"redis://{host}:{port}",
    password=password,
    socket_connect_timeout=5,
    socket_timeout=10,
)

# Main commands để lấy metrics
info_all    = await client.info("all")          # Tất cả INFO sections
info_memory = await client.info("memory")
info_stats  = await client.info("stats")
info_repl   = await client.info("replication")
info_clients = await client.info("clients")
info_persist = await client.info("persistence")
config      = await client.config_get("*")      # Toàn bộ config
slowlog     = await client.slowlog_get(128)     # 128 entries gần nhất
cluster_info = await client.cluster_info()     # Redis Cluster only
cluster_nodes = await client.cluster_nodes()   # Redis Cluster only
latency_history = await client.latency_history("command")  # Latency
```

### 4.2 Memory Metrics (INFO memory)

| Metric | INFO key | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------|----------------|-----------------|
| `used_memory_human` | `used_memory` | >75% maxmemory | >90% maxmemory |
| `used_memory_rss` | `used_memory_rss` | — | — |
| `mem_fragmentation_ratio` | `mem_fragmentation_ratio` | >1.5 | >2.0 |
| `maxmemory` | `maxmemory` | 0 = unlimited (WARNING) | — |
| `maxmemory_policy` | `maxmemory_policy` | noeviction + gần đầy | — |
| `mem_allocator` | `mem_allocator` | — | — |
| `active_defrag_running` | `active_defrag_running` | — | — |
| `lazyfree_pending_objects` | `lazyfree_pending_objects` | >1000 | >10000 |
| `allocator_frag_ratio` | `allocator_frag_ratio` | >1.5 | >2.0 |

**Memory sử dụng thực tế:**
```
used_memory_percent = used_memory / maxmemory × 100
(Nếu maxmemory = 0 → so với available OS RAM)
```

### 4.3 Performance Metrics (INFO stats)

| Metric | INFO key | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------|----------------|-----------------|
| `instantaneous_ops_per_sec` | `instantaneous_ops_per_sec` | Giảm >50% đột ngột | Drop về 0 |
| `keyspace_hits` | `keyspace_hits` | — | — |
| `keyspace_misses` | `keyspace_misses` | — | — |
| `hit_rate` | Tính: hits/(hits+misses) | <80% | <60% |
| `evicted_keys` | `evicted_keys` | >0 (tăng đột biến) | >1000/giây |
| `expired_keys` | `expired_keys` | — | — |
| `rejected_connections` | `rejected_connections` | >0 | >10 |
| `total_commands_processed` | `total_commands_processed` | — | — |
| `instantaneous_input_kbps` | `instantaneous_input_kbps` | — | — |
| `instantaneous_output_kbps` | `instantaneous_output_kbps` | — | — |
| `keyspace_hits + misses trend` | — | Miss rate tăng đột biến | — |

### 4.4 Client & Connection Metrics (INFO clients)

| Metric | INFO key | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------|----------------|-----------------|
| `connected_clients` | `connected_clients` | >80% maxclients | >90% maxclients |
| `maxclients` | CONFIG maxclients | — | — |
| `blocked_clients` | `blocked_clients` | >10 | >100 |
| `tracking_clients` | `tracking_clients` | — | — |
| `clients_in_timeout_table` | `clients_in_timeout_table` | >100 | — |
| `total_blocking_keys` | `total_blocking_keys` | >100 | — |

### 4.5 Replication Metrics (INFO replication) — Trên Master

| Metric | INFO key | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------|----------------|-----------------|
| `role` | `role` | — | — |
| `connected_slaves` | `connected_slaves` | < expected_replicas | 0 (khi cần replica) |
| `repl_backlog_size` | `repl_backlog_size` | — | — |
| `repl_backlog_active` | `repl_backlog_active` | — | — |
| Slave `lag` per replica | `slave0: ...,lag=N` | >10s | >60s |
| Slave `offset` vs master | — | Lag bytes >100MB | >1GB |
| `master_failover_state` | `master_failover_state` | "failover-in-progress" | — |

### 4.6 Replication Metrics — Trên Slave/Replica

| Metric | INFO key | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------|----------------|-----------------|
| `master_host` | `master_host` | — | — |
| `master_link_status` | `master_link_status` | — | "down" = CRITICAL |
| `master_last_io_seconds_ago` | `master_last_io_seconds_ago` | >10s | >60s |
| `master_sync_in_progress` | `master_sync_in_progress` | 1 = đang sync (OK) | — |
| `slave_repl_offset vs master` | — | Gap >100MB | >1GB |
| `slave_read_only` | `slave_read_only` | 0 = Warning (không nên ghi vào slave) | — |
| `replica_priority` | `replica_priority` | — | — |

### 4.7 Persistence Metrics (INFO persistence)

| Metric | INFO key | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------|----------------|-----------------|
| `rdb_last_bgsave_status` | `rdb_last_bgsave_status` | — | "err" |
| `rdb_last_save_time` | `rdb_last_save_time` | >3600s (1hr) ago | >86400s (24hr) |
| `rdb_changes_since_last_save` | `rdb_changes_since_last_save` | >100000 | >1000000 |
| `rdb_current_bgsave_time_sec` | `rdb_current_bgsave_time_sec` | >60s | >300s |
| `aof_enabled` | `aof_enabled` | 0 = disabled (check if intended) | — |
| `aof_last_rewrite_status` | `aof_last_rewrite_status` | — | "err" |
| `aof_last_bgrewrite_status` | `aof_last_bgrewrite_status` | — | "err" |
| `aof_rewrite_in_progress` | `aof_rewrite_in_progress` | — | — |
| `aof_buffer_length` | `aof_buffer_length` | >4MB | >64MB |
| `loading` | `loading` | 1 = đang load RDB/AOF | — |

### 4.8 Slow Log

```python
# SLOWLOG GET 128 — lấy 128 slow commands gần nhất
# Default slowlog-log-slower-than = 10000 microseconds (10ms)
slowlog = await client.slowlog_get(128)

# Mỗi entry:
# {id, timestamp, duration_us, command, client_addr, client_name}
```

| Phân tích | Ngưỡng |
|-----------|--------|
| Slow commands >100ms | WARNING |
| Slow commands >1000ms | CRITICAL |
| KEYS command xuất hiện | WARNING — production anti-pattern |
| SMEMBERS/LRANGE trên large collection | WARNING |
| SORT command | WARNING — CPU intensive |
| DEBUG SLEEP | CRITICAL — ai đó gọi nhầm |
| Tần suất slow log > 10/phút | WARNING |

### 4.9 Keyspace Analysis

```python
# INFO keyspace — thống kê theo database
info_keyspace = await client.info("keyspace")
# db0: keys=1234567,expires=100000,avg_ttl=3600000

# DEBUG OBJECT key — xem encoding và size của key cụ thể (dùng cẩn thận)
# MEMORY USAGE key — kích thước memory của key (Redis 4+)
# OBJECT ENCODING key — encoding type

# SCAN để lấy sample keys (không dùng KEYS)
# Scan một phần để estimate key distribution
```

| Metric | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------------|-----------------|
| `total_keys` | Tăng đột biến | — |
| `expires` / `total_keys` ratio | <10% (nhiều key không expire) | — |
| `avg_ttl` | 0 = nhiều key không có TTL | — |
| Keys không có TTL | >50% total | >80% total |

### 4.10 Redis Cluster-specific (INFO cluster + CLUSTER commands)

```python
cluster_info  = await client.cluster_info()
cluster_nodes = await client.cluster_nodes()
```

| Metric | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------------|-----------------|
| `cluster_enabled` | — | — |
| `cluster_state` | — | "fail" |
| `cluster_slots_assigned` | < 16384 | 0 |
| `cluster_slots_ok` | < cluster_slots_assigned | 0 |
| `cluster_slots_pfail` | >0 | >10% of total |
| `cluster_slots_fail` | >0 | >0 (luôn critical) |
| `cluster_known_nodes` | < expected | — |
| `cluster_size` | < expected_masters | < majority |
| `cluster_current_epoch` | — | — |
| Node state per node | `pfail` | `fail` |
| Slot coverage | < 100% | < 100% (always critical) |

### 4.11 Sentinel-specific

```python
# Connect đến Sentinel port (26379)
sentinel_client = aioredis.Redis(host=host, port=26379, password=password)

sentinel_masters  = await sentinel_client.sentinel_masters()
sentinel_slaves   = await sentinel_client.sentinel_slaves("master_name")
sentinel_sentinels = await sentinel_client.sentinel_sentinels("master_name")
```

| Metric | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------------|-----------------|
| `num-slaves` | < expected | 0 |
| `num-other-sentinels` | < (quorum-1) | 0 |
| `quorum` | quorum > num-sentinels | — |
| `flags` | "s_down" | "o_down" |
| `last-ping-sent` ms | >5000ms | >30000ms |
| `last-ok-ping-reply` ms | >5000ms | >30000ms |
| `failover-timeout` | — | — |
| `master_link_status` | — | "err" |
| Recent failover | Trong 24h | — |

---

## 5. SSH Log Analysis

### 5.1 Auto-detect log paths

```python
DEFAULT_REDIS_LOG_PATHS = [
    "/var/log/redis/redis-server.log",
    "/var/log/redis-server.log",
    "/var/log/redis.log",
    "/var/log/redis/redis.log",
    "/opt/redis/log/redis.log",
    "/home/redis/log/redis-server.log",
]

DEFAULT_SENTINEL_LOG_PATHS = [
    "/var/log/redis/sentinel.log",
    "/var/log/redis-sentinel.log",
    "/opt/redis/log/sentinel.log",
]
```

### 5.2 Redis Server Log Patterns

Redis dùng ký hiệu level: `*` = verbose, `.` = debug, `-` = notice, `#` = warning

```bash
tail -n 2000 /var/log/redis/redis-server.log
```

| Pattern | Mức độ | Ý nghĩa |
|---------|--------|---------|
| `# Out of memory` | CRITICAL | Redis bị OOM |
| `# MISCONF Redis is configured to save RDB snapshots` | CRITICAL | Không thể ghi RDB — disk đầy hoặc permission |
| `# Failed opening .rdb for saving` | CRITICAL | RDB save failed |
| `# Errors saving DB` | CRITICAL | Persistence error |
| `# MASTER aborted replication` | CRITICAL | Replication bị master abort |
| `# Error condition on socket for SYNC` | WARNING | Replication connection error |
| `* SLAVE OF` | INFO | Slave assignment |
| `* Connecting to MASTER` | INFO | Replica đang kết nối master |
| `* MASTER <-> REPLICA sync started` | INFO | Full sync bắt đầu |
| `* MASTER <-> REPLICA sync: Finished` | INFO | Full sync hoàn thành |
| `# Replication timeout` | WARNING | Replication timeout |
| `# Connection with replica lost` | WARNING | Replica disconnect |
| `# WARNING: 32 bit instance detected` | INFO | — |
| `# Memory usage is critical` | CRITICAL | Memory |
| `# maxmemory policy kick` | WARNING | Eviction đang xảy ra |
| `* DB saved on disk` | INFO | RDB save thành công |
| `# Background saving error` | CRITICAL | RDB background save fail |
| `* AOF rewrite: X MB of memory used by copy-on-write` | WARNING nếu cao | CoW memory spike |
| `# AOF rewrite failed` | CRITICAL | AOF rewrite failure |
| `# Fork failed` | CRITICAL | không thể fork cho RDB/AOF → memory không đủ |
| `# Can't save in background: fork` | CRITICAL | Fork failure |
| `* RDB: X MB of memory used by copy-on-write` | WARNING nếu cao | Memory spike khi save |
| `# Cluster state changed: fail` | CRITICAL | Redis Cluster fail |
| `# NOAUTH Authentication required` | WARNING | Unauthenticated connection |
| `# ERR Client sent AUTH` | WARNING | Auth attempts |
| `* DB 0: X keys (Y volatile)` | INFO | Keyspace stats on startup |
| `# WARNING overcommit_memory is set to 0` | WARNING | OS config issue |
| `# WARNING: The TCP backlog setting` | WARNING | OS config issue |
| `# WARNING you have Transparent Huge Pages` | WARNING | THP ảnh hưởng performance |
| `* Server initialized` | INFO | Startup |
| `# User requested shutdown` | INFO | Planned shutdown |
| `# SIGTERM received` | INFO | Shutdown signal |

### 5.3 Sentinel Log Patterns

```bash
tail -n 1000 /var/log/redis/sentinel.log
```

| Pattern | Mức độ | Ý nghĩa |
|---------|--------|---------|
| `+failover-triggered` | WARNING | Failover bắt đầu |
| `+failover-state-wait-start` | INFO | Failover state machine |
| `+elected-leader` | INFO | Sentinel nào chủ trì failover |
| `+promoted-slave` | WARNING | Slave được promote thành master |
| `+failover-end` | INFO | Failover hoàn thành |
| `-failover-abort-master-is-back` | INFO | Failover abort vì master trở lại |
| `+sentinel` + new sentinel | INFO | Sentinel mới join |
| `-sentinel` | WARNING | Sentinel leave |
| `+slave` | INFO | Slave được detect |
| `-role-change` | WARNING | Role change |
| `+sdown` (Subjective Down) | WARNING | Một sentinel detect master down |
| `+odown` (Objective Down) | CRITICAL | Quorum đồng ý master down |
| `-odown` | INFO | Master trở lại |
| `# Sentinel cannot reach majority` | CRITICAL | Sentinel mất quorum |
| `+vote-for-leader` | INFO | Voting |
| `+config-update-from-sentinel` | INFO | Config sync |

---

## 6. Server Health Integration

### 6.1 OS Metrics quan trọng với Redis

| OS Metric | Ảnh hưởng Redis | Mức độ |
|-----------|----------------|--------|
| `ram_used_percent` | Redis in-memory — OS RAM là giới hạn cứng | 🔴 Rất cao |
| `ram_available_mb` | Redis + OS page cache + overhead | 🔴 Rất cao |
| `swap_used_percent` | Redis bị swap → latency tăng nghìn lần | 🔴 Rất cao |
| `disk_write_latency_ms` (persistence disk) | RDB/AOF write latency → save chậm | 🟠 Cao |
| `disk_used_percent` (data disk) | RDB/AOF không ghi được | 🟠 Cao |
| `cpu_usage_percent` | Redis single-threaded — CPU spike = latency | 🟠 Cao |
| `net_bandwidth_out` | Replication traffic + client responses | 🟡 Trung bình |
| `system_transparent_hugepages` | THP active → latency spikes, fork slower | 🟠 Cao |
| `vm_overcommit_memory` | 0 = fork có thể fail → RDB/AOF fail | 🟠 Cao |
| `oom_kill_events` | Redis process có thể đã bị kill | 🔴 Rất cao |

### 6.2 OS↔Redis Correlation Rules

```python
REDIS_CORRELATION_RULES = [
    CorrelationRule(
        name="swap_causes_latency",
        condition=lambda s, r: (
            s.swap_used_percent > 10 and r.avg_latency_ms > 5
        ),
        correlation=OSRedisCorrelation(
            os_issue="Swap đang được sử dụng (>10%)",
            redis_symptom="Latency tăng cao",
            correlation_type="LIKELY_CAUSE",
            explanation="Redis hoạt động tốt nhất khi hoàn toàn trong RAM. "
                       "Swap I/O ~ms so với RAM ~ns → bất kỳ swap nào cũng gây "
                       "latency spike rõ rệt. Redis NÊN được cấu hình để không bao giờ swap.",
            recommended_layer="OS",
        )
    ),
    CorrelationRule(
        name="low_ram_causes_eviction",
        condition=lambda s, r: (
            s.ram_available_mb < 512 and r.eviction_rate_per_sec > 0
        ),
        correlation=OSRedisCorrelation(
            os_issue="OS RAM còn rất ít (<512MB available)",
            redis_symptom="Redis đang evict keys",
            correlation_type="LIKELY_CAUSE",
            explanation="OS thiếu RAM → kernel có thể reclaim memory từ Redis process "
                       "hoặc Redis maxmemory limit được set quá thấp so với workload. "
                       "Eviction = data loss trong cache.",
            recommended_layer="BOTH",
        )
    ),
    CorrelationRule(
        name="oom_kill_caused_restart",
        condition=lambda s, r: (
            s.oom_kill_events > 0 and r.server_uptime_seconds < 3600
        ),
        correlation=OSRedisCorrelation(
            os_issue="OOM Killer đã kích hoạt",
            redis_symptom="Redis uptime ngắn (< 1 giờ)",
            correlation_type="LIKELY_CAUSE",
            explanation="OOM Killer có thể đã kill Redis process → restart. "
                       "Sau restart, Redis mất toàn bộ data (nếu không có persistence).",
            recommended_layer="OS",
        )
    ),
    CorrelationRule(
        name="thp_causes_latency_spikes",
        condition=lambda s, r: (
            s.transparent_hugepages_enabled and
            r.latency_spike_count > 5  # Từ LATENCY HISTORY
        ),
        correlation=OSRedisCorrelation(
            os_issue="Transparent Huge Pages (THP) đang bật",
            redis_symptom="Latency spikes định kỳ",
            correlation_type="LIKELY_CAUSE",
            explanation="THP gây ra latency spikes do memory defragmentation và "
                       "fork overhead lớn hơn. Redis khuyến cáo tắt THP trong production.",
            recommended_layer="OS",
        )
    ),
    CorrelationRule(
        name="disk_slow_causes_rdb_failure",
        condition=lambda s, r: (
            s.disk_io_await_ms > 100 and
            r.rdb_last_bgsave_status == "err"
        ),
        correlation=OSRedisCorrelation(
            os_issue="Disk I/O latency cao (>100ms)",
            redis_symptom="RDB background save failed",
            correlation_type="LIKELY_CAUSE",
            explanation="RDB save phải write toàn bộ dataset ra disk — "
                       "disk chậm → save timeout → bgsave error.",
            recommended_layer="OS",
        )
    ),
    CorrelationRule(
        name="low_ram_causes_fork_failure",
        condition=lambda s, r: (
            s.ram_available_mb < 1024 and
            "fork" in r.recent_log_errors  # "Can't save in background: fork"
        ),
        correlation=OSRedisCorrelation(
            os_issue="OS RAM không đủ để fork",
            redis_symptom="Background save/AOF rewrite failed (fork error)",
            correlation_type="LIKELY_CAUSE",
            explanation="Fork cần ít nhất bằng lượng memory Redis đang dùng "
                       "(copy-on-write). RAM thiếu → fork fail → không có RDB/AOF backup. "
                       "Fix: vm.overcommit_memory=1 hoặc thêm RAM.",
            recommended_layer="BOTH",
        )
    ),
]
```

### 6.3 OS Config Check qua SSH

Ngoài metrics thông thường, cần check thêm OS config quan trọng cho Redis:

```bash
# Transparent Huge Pages
cat /sys/kernel/mm/transparent_hugepage/enabled
# Redis muốn thấy: [never] — nếu [always] hoặc [madvise] → WARNING

# vm.overcommit_memory
sysctl vm.overcommit_memory
# Redis muốn: 1 — nếu 0 → fork có thể fail

# Max open file descriptors
ulimit -n
# Redis cần ít nhất: maxclients + 32 (internal)

# TCP backlog
sysctl net.core.somaxconn
sysctl net.ipv4.tcp_max_syn_backlog
# Nên >= Redis tcp-backlog config (default 511)

# Swap
cat /proc/swaps
free -m
# Redis production: swap nên = 0 hoặc rất nhỏ
```

---

## 7. Topology-specific Analysis

```python
class RedisSentinelAnalysis(BaseModel):
    sentinel_count: int
    healthy_sentinels: int
    quorum: int
    quorum_achievable: bool              # healthy_sentinels >= quorum
    master_name: str
    current_master_host: str | None
    recent_failovers: list[FailoverEvent]
    sentinel_agreement: bool             # Tất cả sentinels đồng ý về master


class RedisClusterAnalysis(BaseModel):
    cluster_enabled: bool
    cluster_state: str                   # "ok" | "fail"
    total_slots: int                     # 16384
    assigned_slots: int
    ok_slots: int
    fail_slots: int
    pfail_slots: int
    master_nodes: list[ClusterNodeDetail]
    replica_nodes: list[ClusterNodeDetail]
    nodes_without_replica: list[str]     # Masters không có replica = single point
    slot_coverage_percent: float
    node_timeout_ms: int
    recent_cluster_events: list[str]     # Từ log


class ClusterNodeDetail(BaseModel):
    node_id: str
    host: str
    port: int
    flags: list[str]                     # "master", "slave", "fail", "pfail"
    master_id: str | None               # Nếu là slave
    slot_ranges: list[tuple[int, int]]   # [(start, end), ...]
    connected: bool
    ping_sent_ms: int
    pong_recv_ms: int


class MasterSlaveAnalysis(BaseModel):
    master_host: str
    slave_details: list[SlaveDetail]
    replication_offset_lag: dict[str, int]  # slave_host → lag bytes
    min_slaves_to_write: int             # min-slaves-to-write config
    current_slaves_connected: int


class SlaveDetail(BaseModel):
    host: str
    port: int
    state: str                           # "online" | "send_bulk" | "wait_bgsave"
    offset: int
    lag_seconds: int
    master_link_status: str             # "up" | "down"
```

---

## 8. LangGraph Agent Flow

```
START
  │
  ▼
[detect_topology]
  │  Connect thử → detect role (master/slave/sentinel/cluster node)
  │  Verify: số master/slave có khớp expected không?
  │
  ▼
[collect_all_parallel]   ← TẤT CẢ NODES × BA KÊNH
  │
  │  asyncio.gather:
  │  ├── node_1: [redis_commands, ssh_log, server_os]
  │  ├── node_2: [redis_commands, ssh_log, server_os]
  │  ├── node_N: [redis_commands, ssh_log, server_os]
  │  └── sentinel_nodes: [sentinel_commands, ssh_log, server_os]  (nếu có)
  │
  ├──(all nodes unreachable)──► END (CLUSTER_DOWN)
  │
  ▼
[collect_slowlog]         ← Chạy SLOWLOG GET trên tất cả nodes
  │
  ▼
[collect_keyspace_sample] ← INFO keyspace + DBSIZE + sample keys
  │
  ▼
[analyze_per_node]        ← Memory, performance, persistence per node
  │
  ▼
[analyze_topology]        ← Sentinel quorum / Cluster slots / Replication lag
  │
  ▼
[analyze_cluster_health]  ← Cross-node patterns, eviction correlation
  │
  ▼
[analyze_os_config]       ← Check THP, overcommit, swap, FD limits
  │
  ▼
[analyze_trends]
  │
  ▼
[llm_reasoning]
  │
  ▼
[build_report]
  │
  ▼
END
```

---

## 9. AgentState

```python
class RedisClusterAgentState(TypedDict):
    cluster_input: RedisClusterInput

    # Per-node data — key = "host:port"
    node_redis_metrics:    dict[str, RedisNodeMetrics]
    node_log_analysis:     dict[str, RedisLogAnalysis]
    node_server_reports:   dict[str, ServerHealthReport]
    node_os_configs:       dict[str, OSRedisConfig]       # THP, overcommit, etc.
    node_collection_errors: dict[str, list[str]]

    # Sentinel data
    sentinel_metrics:      dict[str, SentinelMetrics]

    # Cluster-wide
    detected_topology:     str
    detected_master:       str | None
    detected_slaves:       list[str]
    role_mismatches:       list[str]
    slowlog_entries:       dict[str, list[SlowlogEntry]]   # per node
    keyspace_stats:        dict[str, KeyspaceStats]

    # Analysis
    node_issues:           dict[str, list[Issue]]
    cluster_issues:        list[ClusterIssue]
    memory_analysis:       ClusterMemoryAnalysis
    performance_analysis:  RedisPerformanceAnalysis
    persistence_analysis:  RedisPersistenceAnalysis
    replication_health:    RedisReplicationHealth
    topology_analysis:     RedisTopologyAnalysis
    os_correlations:       dict[str, list[OSRedisCorrelation]]
    cross_node_correlations: list[CrossNodeCorrelation]
    trend_analysis:        RedisTrendAnalysis | None

    # LLM
    llm_analysis:          str
    recommendations:       list[Recommendation]
    cluster_status:        RedisClusterStatus
    cluster_health_score:  int

    # Final
    report:                RedisClusterHealthReport | None
    error:                 str | None
```

---

## 10. LLM Prompt — Redis-aware

```python
REDIS_SYSTEM_PROMPT = """
Bạn là chuyên gia vận hành Redis trong môi trường Telco với kinh nghiệm về
session store, caching, rate limiting, và real-time data.

Bạn nhận được thông tin từ BA nguồn cho mỗi Redis node:
1. Redis commands (INFO, SLOWLOG, CLUSTER INFO...) — metrics đầy đủ
2. Log file — redis-server.log và sentinel.log
3. Server OS — RAM, CPU, Disk, Swap, và OS config (THP, overcommit)

NGUYÊN TẮC PHÂN TÍCH REDIS TRONG TELCO:

MEMORY — ưu tiên số 1:
- Redis hoàn toàn in-memory: RAM là giới hạn cứng tuyệt đối
- Memory >90% = data sắp bị evict hoặc OOM sắp xảy ra
- Fragmentation ratio >1.5 = memory bị phân mảnh, dùng không hiệu quả
- Eviction KHÔNG PHẢI bình thường trong Telco — data loss!
- Fork (RDB/AOF) cần 2× memory trong worst case

PERFORMANCE:
- Redis single-threaded: 1 slow command block toàn bộ
- KEYS pattern trong production = anti-pattern nghiêm trọng
- Hit rate <80% = cache không hiệu quả
- Latency spike + THP bật = tắt THP ngay

PERSISTENCE:
- Môi trường Telco: nên có ít nhất RDB backup
- AOF rewrite fail + disk đầy = no recovery point
- Slave làm backup tốt hơn chỉ dùng persistence

OS CONFIG rất quan trọng với Redis:
- THP nên OFF: /sys/kernel/mm/transparent_hugepage/enabled = never
- vm.overcommit_memory = 1 để tránh fork failure
- Swap nên = 0 hoặc rất nhỏ cho Redis

QUAN TRỌNG: Chỉ đề xuất, KHÔNG tự thực thi. Trả lời bằng tiếng Việt.
"""
```

---

## 11. Cấu trúc thư mục

```
redis-health-agent/
├── README.md
├── pyproject.toml
├── .env.example
│
├── src/
│   └── redis_agent/
│       ├── __init__.py
│       │
│       ├── collectors/
│       │   ├── redis_client.py      # Async Redis client (redis.asyncio)
│       │   ├── redis_commands.py    # Tất cả commands cần chạy
│       │   ├── sentinel_client.py   # Sentinel-specific commands
│       │   └── cluster_client.py    # Redis Cluster commands
│       │
│       ├── log_collectors/
│       │   ├── ssh_client.py        # Tái dùng từ server-agent
│       │   ├── redis_log.py         # Parse redis-server.log
│       │   └── sentinel_log.py      # Parse sentinel.log
│       │
│       ├── server_collector/
│       │   └── adapter.py           # Tái dùng ServerCollector
│       │                            # Bổ sung: check OS config (THP, overcommit)
│       │
│       ├── topology/
│       │   ├── detector.py          # Detect role, topology type
│       │   ├── sentinel_analyzer.py # Sentinel quorum analysis
│       │   ├── cluster_analyzer.py  # Redis Cluster slot/node analysis
│       │   └── replication_analyzer.py  # Master-Slave lag analysis
│       │
│       ├── analyzer/
│       │   ├── thresholds.py        # Memory, latency, replication thresholds
│       │   ├── log_patterns.py      # Redis + Sentinel log patterns
│       │   ├── correlation.py       # OS↔Redis correlation rules
│       │   ├── memory_analyzer.py   # Chuyên phân tích memory
│       │   ├── slowlog_analyzer.py  # Phân tích slow commands
│       │   └── cluster_analyzer.py  # Cluster-level aggregation
│       │
│       ├── agent/
│       │   ├── state.py
│       │   ├── prompts.py
│       │   └── graph.py
│       │
│       ├── models/
│       │   ├── input.py
│       │   ├── metrics.py           # RedisNodeMetrics, SentinelMetrics
│       │   ├── cluster_models.py    # RedisClusterAnalysis, SentinelAnalysis
│       │   ├── log_models.py
│       │   └── output.py
│       │
│       └── main.py
│
├── tests/
│   └── fixtures/
│       ├── mock_redis_info.py       # Sample INFO command output
│       ├── mock_sentinel.py
│       ├── mock_cluster.py
│       ├── mock_redis_logs.py
│       └── mock_server_reports.py
│
└── examples/
    ├── check_standalone.py
    ├── check_sentinel.py
    ├── check_cluster.py
    └── check_multiple_redis.py
```

---

## 12. Dependencies

```toml
[project]
name = "redis-health-agent"
version = "0.1.0"
requires-python = ">=3.11"

dependencies = [
    "pydantic>=2.7",
    "python-dotenv>=1.0",

    # Redis client (async)
    "redis>=5.0",                    # redis[asyncio] — official client, async support

    # SSH (log collection + OS config check + server OS)
    "asyncssh>=2.14",

    # Agent framework
    "langgraph>=0.2",
    "langchain-anthropic>=0.2",
    "anthropic>=0.30",

    # Async + data
    "anyio>=4.4",
    "numpy>=1.26",
    "pandas>=2.2",

    # Logging & CLI
    "structlog>=24.2",
    "typer>=0.12",
    "rich>=13.7",

    # Reuse
    "server-health-agent>=0.1.0",
]
```

---

## 13. Xử lý lỗi & Edge Cases

| Tình huống | Xử lý |
|-----------|--------|
| Redis AUTH fail | UNREACHABLE với lý do cụ thể "authentication failed" |
| Redis đang LOADING (startup) | Status = LOADING, không phải error. Báo cáo "Redis is loading data, wait..." |
| maxmemory = 0 (unlimited) | WARNING: "Redis không có memory limit — OOM risk nếu data tăng" |
| Eviction đang xảy ra | CRITICAL — cần tăng maxmemory hoặc thêm RAM |
| Slave không kết nối master | CRITICAL — check master_link_status = "down" |
| Redis Cluster: fail slots > 0 | CRITICAL — data không accessible |
| Redis Cluster: slot coverage < 100% | CRITICAL — cluster không phục vụ được toàn bộ keyspace |
| Sentinel: quorum không đạt được | CRITICAL — failover không hoạt động |
| Sentinel failover gần đây (<1hr) | WARNING — cần điều tra tại sao master fail |
| THP đang bật | WARNING — đề xuất tắt ngay |
| vm.overcommit_memory = 0 | WARNING — RDB/AOF fork có thể fail |
| Swap đang được dùng | WARNING/CRITICAL tùy mức độ |
| Slow commands KEYS/SMEMBERS trên large set | CRITICAL — chỉ 1 command này block toàn bộ |
| AOF buffer > 64MB | CRITICAL — AOF rewrite đang lag nghiêm trọng |
| RDB chưa save >24h | WARNING — nếu xảy ra crash sẽ mất nhiều data |
| Memory fragmentation >2.0 | WARNING — cần MEMORY PURGE hoặc restart |

---

## 14. Health Score

```
cluster_health_score = memory_score × 0.35
                     + replication_score × 0.25
                     + performance_score × 0.20
                     + persistence_score × 0.10
                     + server_score × 0.10

memory_score:
  used < 70%: 100
  used 70-80%: 80
  used 80-90%: 50
  used >90%: 20
  eviction active: -30 penalty

replication_score:
  all replicas connected, lag <10s: 100
  some lag 10-60s: 70
  replica disconnected: 30
  no replicas (khi cần): 40

cluster_penalty:
  cluster_state = "fail": × 0.1
  fail_slots > 0: × 0.2
  sentinel quorum fail: × 0.3
  swap > 30%: × 0.7

Status:
  80-100 → HEALTHY
  60-79  → DEGRADED
  40-59  → CRITICAL
  0-39   → CRITICAL/DOWN
```

---

## 15. Output mẫu

```
╔══════════════════════════════════════════════════════════════════╗
║  REDIS CLUSTER HEALTH REPORT                                     ║
║  PROD-SESSION-SENTINEL | Redis 7.2 + Sentinel                   ║
║  2025-05-20 14:50:11 | Duration: 11.2s                          ║
╠══════════════════════════════════════════════════════════════════╣
║  STATUS: 🔴 CRITICAL | HEALTH SCORE: 42/100                     ║
╠══════════════════════════════════════════════════════════════════╣
║  🏗️  TOPOLOGY                                                    ║
║  Master  @ 10.1.5.100  🔴 Memory: 93% (CRITICAL, evicting)     ║
║  Slave 1 @ 10.1.5.101  ✅ Lag: 0.2s                             ║
║  Slave 2 @ 10.1.5.102  ✅ Lag: 0.3s                             ║
║  Sentinels: 3/3 healthy | Quorum: OK                            ║
╠══════════════════════════════════════════════════════════════════╣
║  🔴 CRITICAL ISSUES                                              ║
║  Memory: 93% (6.2GB/6.7GB) — evicting 1,234 keys/giây          ║
║  maxmemory_policy: allkeys-lru (đang tự evict session keys!)    ║
║  Fragmentation ratio: 1.8 (cao — memory bị phân mảnh)          ║
╠══════════════════════════════════════════════════════════════════╣
║  🐌 SLOW COMMANDS (24 entries trong 1h)                          ║
║  KEYS session:* — 3.4s (!!) — PRODUCTION ANTI-PATTERN           ║
║  SMEMBERS user:12345:perms — 890ms (large set)                  ║
╠══════════════════════════════════════════════════════════════════╣
║  🖥️  OS CORRELATION                                              ║
║  Master: swap 18% active → Redis latency 8ms avg (bình thường  ║
║  nên <1ms) — swap gây latency spike                             ║
║  THP: [always] trên tất cả nodes → latency spikes               ║
╠══════════════════════════════════════════════════════════════════╣
║  ĐỀ XUẤT                                                         ║
║  [1] 🔴 SA [OS] — Tắt THP trên tất cả nodes NGAY               ║
║      echo never > /sys/kernel/mm/transparent_hugepage/enabled   ║
║  [2] 🔴 SA [OS] — Tăng RAM hoặc giảm swap                      ║
║  [3] 🔴 DBA [REDIS] — Tăng maxmemory hoặc scale cluster         ║
║  [4] 🔴 DEV [APP] — Tìm và sửa KEYS * trong application code   ║
║  [5] 🟡 DBA [REDIS] — MEMORY PURGE để giảm fragmentation        ║
╚══════════════════════════════════════════════════════════════════╝
```

---

*Spec đủ để implement Redis Health Check Agent Phase 1 với đầy đủ topology: Standalone, Master-Slave, Sentinel, Redis Cluster. Ba kênh song song: Redis commands + SSH log + Server OS (bao gồm OS config check). Memory là KPI trọng tâm.*
