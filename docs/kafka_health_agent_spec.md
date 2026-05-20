# Kafka Health Check Agent — Telco AIOps
> Tài liệu đặc tả kỹ thuật chi tiết cho Claude Code  
> Topology: Standalone · KRaft Cluster · Zookeeper-based Cluster · Multi-DC Stretch Cluster  
> Nguồn dữ liệu: **Kafka Admin API + JMX metrics** + **SSH log analysis** + **Server OS health** (tái dùng Server Agent)

---

## 1. Tổng quan

### 1.1 Bối cảnh

Agent này là **Agent thứ 3** trong hệ sinh thái multi-agent AIOps Telco. Kafka đóng vai trò **xương sống messaging** trong kiến trúc Telco hiện đại — xử lý CDR (Call Detail Records), billing events, network alarms, signaling data với throughput hàng triệu messages/giây. Một sự cố Kafka có thể làm tê liệt toàn bộ chuỗi xử lý dữ liệu real-time.

Kafka trong Telco thường triển khai theo cluster với **3-9 brokers**, kết hợp với Zookeeper (legacy) hoặc KRaft (Kafka 2.8+) để quản lý metadata. Consumer lag là chỉ số quan trọng nhất — lag tăng cao đồng nghĩa với việc downstream services đang không xử lý kịp dữ liệu.

### 1.2 Topology được hỗ trợ

| Topology | Mô tả |
|----------|-------|
| **Standalone** | 1 broker, thường dùng dev/test |
| **KRaft Cluster** | Cluster không cần Zookeeper (Kafka 2.8+, recommended cho Kafka 3+) |
| **Zookeeper-based Cluster** | Cluster truyền thống với Zookeeper ensemble |
| **Multi-DC Stretch** | Cluster trải rộng trên nhiều datacenter (MirrorMaker2 hoặc native stretch) |
| **Confluent Platform** | Kafka + Schema Registry + Kafka Connect + KSQL |

### 1.3 Nguyên tắc thiết kế

- **Agent chỉ đề xuất, không tự hành động** — human approve
- **Read-Only** — chỉ đọc metrics, không produce/consume/alter topics
- **Cluster-first** — đánh giá sức khỏe cả cluster, không chỉ từng broker
- **Consumer-lag-aware** — consumer lag là KPI số một trong Telco
- **Reuse không rewrite** — tái dùng ServerCollector từ Server Agent

---

## 2. Input

### 2.1 Models

```python
class KafkaClusterInput(BaseModel):
    topology: KafkaTopologyType
    cluster_name: str                    # VD: "PROD-CDR-KAFKA"
    environment: Literal["production", "staging", "development"] = "production"
    
    # Brokers
    brokers: list[KafkaBrokerInput]
    expected_broker_count: int | None = None
    
    # Zookeeper (nếu dùng Zookeeper-based cluster)
    zookeeper_nodes: list[ZookeeperNodeInput] | None = None
    
    # Schema Registry (nếu dùng Confluent)
    schema_registry_urls: list[str] | None = None
    
    # Kafka Connect (nếu có)
    kafka_connect_urls: list[str] | None = None
    
    # Credentials
    ssh_credentials: SSHCredentials | None = None
    kafka_security: KafkaSecurityConfig | None = None  # SSL/SASL nếu có
    
    # Consumer groups cần monitor đặc biệt (Telco critical)
    monitored_consumer_groups: list[str] | None = None
    critical_topics: list[str] | None = None   # Topics quan trọng cần check kỹ
    
    # Prefetched server reports từ Orchestrator
    prefetched_server_reports: dict[str, ServerHealthReport] = {}
    
    # Historical
    historical_metrics: KafkaHistoricalMetrics | None = None


class KafkaTopologyType(str, Enum):
    STANDALONE              = "standalone"
    KRAFT_CLUSTER           = "kraft_cluster"
    ZOOKEEPER_CLUSTER       = "zookeeper_cluster"
    MULTI_DC_MIRRORMAKER    = "multi_dc_mirrormaker2"
    CONFLUENT_PLATFORM      = "confluent_platform"


class KafkaBrokerInput(BaseModel):
    host: str
    kafka_port: int = 9092              # Plaintext
    jmx_port: int = 9999               # JMX port để lấy metrics
    broker_id: int | None = None        # Auto-detect nếu None
    rack: str | None = None            # Rack ID (cho rack-aware replication)
    datacenter: str | None = None
    node_name: str | None = None
    ssh_credentials_override: SSHCredentials | None = None


class ZookeeperNodeInput(BaseModel):
    host: str
    client_port: int = 2181
    jmx_port: int = 9998
    node_name: str | None = None
    ssh_credentials_override: SSHCredentials | None = None


class KafkaSecurityConfig(BaseModel):
    security_protocol: str = "PLAINTEXT"  # PLAINTEXT | SSL | SASL_PLAINTEXT | SASL_SSL
    sasl_mechanism: str | None = None     # PLAIN | SCRAM-SHA-256 | GSSAPI (Kerberos)
    sasl_username: str | None = None
    sasl_password: str | None = None
    ssl_cafile: str | None = None
    ssl_certfile: str | None = None
    ssl_keyfile: str | None = None


class KafkaHistoricalMetrics(BaseModel):
    # (timestamp, value) trong 10 ngày gần nhất
    messages_in_per_sec: list[tuple[datetime, float]] | None = None
    bytes_in_per_sec: list[tuple[datetime, float]] | None = None
    consumer_lag_per_group: dict[str, list[tuple[datetime, float]]] | None = None
    under_replicated_partitions: list[tuple[datetime, int]] | None = None


class SSHCredentials(BaseModel):
    username: str
    password: str | None = None
    ssh_key_path: str | None = None
    ssh_port: int = 22
    connect_timeout: int = 10
    command_timeout: int = 30
    kafka_log_dir: str | None = None      # Override: /var/log/kafka/
    zk_log_dir: str | None = None         # Override: /var/log/zookeeper/
```

### 2.2 Ví dụ Input

#### Kafka KRaft Cluster (3 brokers, không cần Zookeeper)
```python
KafkaClusterInput(
    topology=KafkaTopologyType.KRAFT_CLUSTER,
    cluster_name="PROD-CDR-KAFKA",
    environment="production",
    expected_broker_count=3,
    brokers=[
        KafkaBrokerInput(host="10.1.4.100", broker_id=1, node_name="kafka-01"),
        KafkaBrokerInput(host="10.1.4.101", broker_id=2, node_name="kafka-02"),
        KafkaBrokerInput(host="10.1.4.102", broker_id=3, node_name="kafka-03"),
    ],
    ssh_credentials=SSHCredentials(username="monitoring-agent",
                                   ssh_key_path="/home/user/.ssh/monitoring_key"),
    critical_topics=["cdr-raw", "billing-events", "network-alarms"],
    monitored_consumer_groups=["billing-processor", "fraud-detector", "cdr-archiver"],
)
```

#### Kafka Zookeeper Cluster (5 brokers + 3 ZK nodes)
```python
KafkaClusterInput(
    topology=KafkaTopologyType.ZOOKEEPER_CLUSTER,
    cluster_name="PROD-SIGNALING-KAFKA",
    expected_broker_count=5,
    brokers=[
        KafkaBrokerInput(host="10.1.4.200", broker_id=1, rack="rack-1"),
        KafkaBrokerInput(host="10.1.4.201", broker_id=2, rack="rack-1"),
        KafkaBrokerInput(host="10.1.4.202", broker_id=3, rack="rack-2"),
        KafkaBrokerInput(host="10.1.4.203", broker_id=4, rack="rack-2"),
        KafkaBrokerInput(host="10.1.4.204", broker_id=5, rack="rack-3"),
    ],
    zookeeper_nodes=[
        ZookeeperNodeInput(host="10.1.4.210", node_name="zk-01"),
        ZookeeperNodeInput(host="10.1.4.211", node_name="zk-02"),
        ZookeeperNodeInput(host="10.1.4.212", node_name="zk-03"),
    ],
    ssh_credentials=SSHCredentials(username="monitoring-agent",
                                   ssh_key_path="/home/user/.ssh/monitoring_key"),
)
```

---

## 3. Output

```python
class KafkaClusterHealthReport(BaseModel):
    cluster_name: str
    topology: str
    environment: str
    check_timestamp: datetime
    check_duration_seconds: float
    kafka_version: str | None

    # Cluster level
    cluster_status: KafkaClusterStatus
    cluster_health_score: int            # 0-100
    cluster_issues: list[ClusterIssue]

    # Per broker
    broker_reports: list[KafkaBrokerReport]
    
    # Zookeeper (nếu có)
    zookeeper_report: ZookeeperReport | None

    # Topics & Partitions
    topic_health: TopicHealthSummary

    # Consumer Groups — KPI quan trọng nhất trong Telco
    consumer_group_health: ConsumerGroupHealthSummary

    # Replication
    replication_health: KafkaReplicationHealth

    # Topology-specific
    topology_analysis: KafkaTopologyAnalysis

    # OS correlations
    os_kafka_correlations: list[OSKafkaCorrelation]
    cross_broker_correlations: list[CrossBrokerCorrelation]

    recommendations: list[Recommendation]
    llm_analysis_summary: str
    collection_errors: dict[str, list[str]]


class KafkaClusterStatus(BaseModel):
    status: Literal["HEALTHY", "DEGRADED", "CRITICAL", "PARTIAL_DOWN", "DOWN"]
    online_brokers: int
    total_brokers: int
    controller_elected: bool
    controller_broker_id: int | None
    under_replicated_partitions: int     # 0 = healthy
    offline_partitions: int             # 0 = healthy
    data_loss_risk: bool


class KafkaBrokerReport(BaseModel):
    broker_id: int
    host: str
    node_name: str | None
    is_controller: bool
    broker_status: Literal["ONLINE", "OFFLINE", "UNREACHABLE"]
    broker_health_score: int
    
    db_metrics: KafkaBrokerMetrics | None
    log_analysis: KafkaLogAnalysis | None
    server_report: ServerHealthReport | None
    
    issues: list[Issue]
    os_correlations: list[OSKafkaCorrelation]


class TopicHealthSummary(BaseModel):
    total_topics: int
    total_partitions: int
    under_replicated_count: int
    offline_partition_count: int
    topics_with_issues: list[TopicIssue]
    largest_topics: list[TopicSizeInfo]   # Top 10 theo size
    critical_topics_status: dict[str, str]  # topic_name → status


class ConsumerGroupHealthSummary(BaseModel):
    total_groups: int
    groups_with_lag: int
    critical_lag_groups: list[ConsumerGroupLag]  # Lag > ngưỡng
    dead_groups: list[str]              # Groups không có active consumer
    monitored_groups_detail: list[ConsumerGroupDetail]
    max_lag_overall: int
    max_lag_group: str | None


class ConsumerGroupDetail(BaseModel):
    group_id: str
    status: str                         # "Stable" | "Rebalancing" | "Empty" | "Dead"
    total_lag: int                      # Tổng lag tất cả partitions
    max_partition_lag: int
    lagging_partitions: int
    active_members: int
    topics: list[str]
    lag_trend: str                      # "INCREASING" | "DECREASING" | "STABLE" | "UNKNOWN"


class KafkaReplicationHealth(BaseModel):
    under_replicated_partitions: int
    offline_partitions: int
    preferred_leader_imbalance: int     # Số partition không có preferred leader
    replication_issues: list[ReplicationIssue]


class OSKafkaCorrelation(BaseModel):
    severity: str
    broker_host: str
    os_issue: str
    kafka_symptom: str
    correlation_type: str
    explanation: str
    recommended_layer: str


class CrossBrokerCorrelation(BaseModel):
    severity: str
    affected_brokers: list[str]
    pattern: str
    explanation: str
    likely_cause: str
```

---

## 4. Metrics cần thu thập

### 4.1 Phương thức thu thập

Kafka expose metrics qua **JMX (Java Management Extensions)**. Agent thu thập bằng cách:

```
Phương án 1 (recommended): jolokia agent
  → Deploy jolokia JAR agent vào Kafka JVM
  → Expose HTTP REST endpoint: http://broker:8778/jolokia/
  → Agent gọi HTTP GET để lấy metrics — không cần JMX client phức tạp

Phương án 2: kafka-admin-client (Python)
  → Dùng confluent-kafka hoặc aiokafka Admin client
  → Lấy được: broker list, topic metadata, consumer group offsets
  → Không lấy được JMX metrics (phải kết hợp)

Phương án 3: SSH + kafka CLI tools
  → SSH vào broker, chạy: kafka-topics.sh, kafka-consumer-groups.sh
  → Fallback khi không có JMX/Jolokia
```

Agent sẽ **ưu tiên Jolokia HTTP → fallback SSH CLI**.

### 4.2 Broker-level Metrics (JMX / Jolokia)

#### Cluster State
| JMX MBean | Metric | Ngưỡng Warning | Ngưỡng Critical |
|-----------|--------|----------------|-----------------|
| `kafka.controller:type=KafkaController,name=ActiveControllerCount` | `Value` | !=1 | 0 hoặc >1 |
| `kafka.controller:type=KafkaController,name=OfflinePartitionsCount` | `Value` | >0 | >5 |
| `kafka.server:type=ReplicaManager,name=UnderReplicatedPartitions` | `Value` | >0 | >10 |
| `kafka.server:type=ReplicaManager,name=UnderMinIsrPartitionCount` | `Value` | >0 | >0 |
| `kafka.server:type=ReplicaManager,name=OfflineReplicaCount` | `Value` | >0 | >0 |
| `kafka.server:type=ReplicaManager,name=LeaderCount` | `Value` | Imbalance >20% | — |
| `kafka.server:type=ReplicaManager,name=PartitionCount` | `Value` | — | — |

#### Throughput & Performance
| JMX MBean | Metric | Ngưỡng Warning | Ngưỡng Critical |
|-----------|--------|----------------|-----------------|
| `kafka.server:type=BrokerTopicMetrics,name=MessagesInPerSec` | `OneMinuteRate` | Thay đổi đột ngột >50% | Drop về 0 |
| `kafka.server:type=BrokerTopicMetrics,name=BytesInPerSec` | `OneMinuteRate` | — | — |
| `kafka.server:type=BrokerTopicMetrics,name=BytesOutPerSec` | `OneMinuteRate` | — | — |
| `kafka.server:type=BrokerTopicMetrics,name=FailedProduceRequestsPerSec` | `OneMinuteRate` | >0 tăng đột biến | >10/s |
| `kafka.server:type=BrokerTopicMetrics,name=FailedFetchRequestsPerSec` | `OneMinuteRate` | >0 tăng đột biến | >10/s |
| `kafka.network:type=RequestMetrics,name=RequestsPerSec,request=Produce` | `OneMinuteRate` | — | — |
| `kafka.network:type=RequestMetrics,name=RequestsPerSec,request=FetchConsumer` | `OneMinuteRate` | — | — |

#### Request Latency
| JMX MBean | Metric | Ngưỡng Warning | Ngưỡng Critical |
|-----------|--------|----------------|-----------------|
| `kafka.network:type=RequestMetrics,name=TotalTimeMs,request=Produce` | `99thPercentile` | >500ms | >1000ms |
| `kafka.network:type=RequestMetrics,name=TotalTimeMs,request=FetchConsumer` | `99thPercentile` | >500ms | >1000ms |
| `kafka.network:type=RequestMetrics,name=TotalTimeMs,request=Metadata` | `99thPercentile` | >100ms | >500ms |
| `kafka.network:type=RequestMetrics,name=LocalTimeMs,request=Produce` | `99thPercentile` | >200ms | >500ms |

#### Log & Disk
| JMX MBean | Metric | Ngưỡng Warning | Ngưỡng Critical |
|-----------|--------|----------------|-----------------|
| `kafka.log:type=LogFlushStats,name=LogFlushRateAndTimeMs` | `999thPercentile` | >500ms | >2000ms |
| `kafka.log:type=Log,name=Size,topic=*,partition=*` | `Value` | — | — |
| `kafka.log:type=LogManager,name=OfflineLogDirectoryCount` | `Value` | >0 | >0 |
| `kafka.server:type=KafkaRequestHandlerPool,name=RequestHandlerAvgIdlePercent` | `OneMinuteRate` | <0.3 | <0.1 |

#### JVM (Kafka chạy trên JVM)
| JMX MBean | Metric | Ngưỡng Warning | Ngưỡng Critical |
|-----------|--------|----------------|-----------------|
| `java.lang:type=Memory,HeapMemoryUsage` | `used/max` | >75% | >90% |
| `java.lang:type=GarbageCollector,name=G1 Young Generation` | `CollectionTime` | GC pause >200ms | GC pause >1000ms |
| `java.lang:type=GarbageCollector,name=G1 Old Generation` | `CollectionCount` | Tăng đột biến | — |
| `java.lang:type=Threading` | `ThreadCount` | >1000 | >2000 |

### 4.3 Consumer Group Metrics (Admin Client)

```python
# Lấy consumer group lag qua kafka-python hoặc confluent-kafka Admin API
# Cực kỳ quan trọng trong Telco — lag = downstream không xử lý kịp

# Với mỗi consumer group:
# - list_consumer_group_offsets() → committed offset của từng partition
# - list_offsets(latest) → end offset của từng partition
# - lag = end_offset - committed_offset

class ConsumerGroupLag(BaseModel):
    group_id: str
    topic: str
    partition: int
    committed_offset: int
    log_end_offset: int
    lag: int                    # log_end_offset - committed_offset
    consumer_id: str | None     # None nếu partition không có consumer
    host: str | None
    lag_trend: str              # Tính bằng cách so với lần check trước
```

**Ngưỡng lag theo loại consumer group (Telco specific):**

| Consumer Type | Ngưỡng Warning | Ngưỡng Critical |
|---------------|----------------|-----------------|
| Real-time CDR processing | >10,000 messages | >100,000 messages |
| Billing events | >5,000 messages | >50,000 messages |
| Network alarms | >1,000 messages | >10,000 messages |
| Archival/ETL | >1,000,000 messages | >10,000,000 messages |
| Fraud detection (real-time) | >5,000 messages | >20,000 messages |

> Lưu ý: Agent nên cho phép cấu hình ngưỡng riêng cho từng consumer group qua `monitored_consumer_groups` config.

### 4.4 Topic & Partition Metrics (Admin Client)

```python
# Lấy qua Kafka AdminClient
admin_metrics = {
    "topic_list": admin.list_topics(),
    "topic_metadata": admin.describe_topics(topics),
    "partition_leaders": ...,
    "under_replicated": ...,
    "offline_partitions": ...,
}

# Check thêm cho critical topics:
# - Retention policy vs actual disk usage
# - ISR (In-Sync Replicas) count vs replication factor
# - Preferred leader election status
```

| Metric | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------------|-----------------|
| `under_replicated_partitions` | >0 | >10 |
| `offline_partitions` | >0 | >0 (luôn critical) |
| `isr_count < replication_factor` per partition | >5% partitions | >20% partitions |
| `preferred_leader_imbalance_percent` | >15% | >30% |

### 4.5 Zookeeper Metrics (nếu dùng ZK-based cluster)

```bash
# Dùng 4-letter words qua SSH hoặc nc/telnet
echo "stat" | nc zk-host 2181    # Server statistics
echo "mntr" | nc zk-host 2181    # Monitor stats (nhiều thông tin hơn)
echo "ruok" | nc zk-host 2181    # Health check đơn giản ("imok" = healthy)
echo "conf" | nc zk-host 2181    # Configuration
```

| Metric | Ngưỡng Warning | Ngưỡng Critical |
|--------|----------------|-----------------|
| `zk_server_state` | observer | không có leader |
| `zk_outstanding_requests` | >10 | >100 |
| `zk_avg_latency` ms | >10ms | >100ms |
| `zk_max_latency` ms | >100ms | >500ms |
| `zk_open_file_descriptor_count` | >80% limit | >90% limit |
| `zk_watch_count` | >100,000 | >500,000 |
| `zk_approximate_data_size` bytes | >500MB | >1GB |
| `zk_pending_syncs` | >0 | — |
| Ensemble quorum | < (size/2+1) alive | — |

### 4.6 KRaft-specific Metrics (Kafka 2.8+)

| JMX MBean | Metric | Ngưỡng |
|-----------|--------|--------|
| `kafka.controller:type=KafkaController,name=ActiveControllerCount` | `Value` | Must be exactly 1 |
| `kafka.server:type=raft-metrics,name=current-leader` | — | -1 = no leader = CRITICAL |
| `kafka.server:type=raft-metrics,name=log-end-offset` | — | Lag giữa nodes |
| `kafka.server:type=raft-metrics,name=voter-connections-count` | — | < expected = WARNING |
| `kafka.server:type=raft-metrics,name=last-applied-record-offset` | — | — |

---

## 5. SSH Log Analysis

### 5.1 Auto-detect log paths

```python
DEFAULT_LOG_PATHS = {
    "kafka": {
        "server_log": [
            "/var/log/kafka/server.log",
            "/opt/kafka/logs/server.log",
            "/kafka/logs/server.log",
            "/home/kafka/logs/server.log",
        ],
        "controller_log": [
            "/var/log/kafka/controller.log",
            "/opt/kafka/logs/controller.log",
        ],
        "state_change_log": [
            "/var/log/kafka/state-change.log",
            "/opt/kafka/logs/state-change.log",
        ],
        "log_cleaner_log": [
            "/var/log/kafka/log-cleaner.log",
        ],
    },
    "zookeeper": {
        "zk_log": [
            "/var/log/zookeeper/zookeeper.log",
            "/opt/zookeeper/logs/zookeeper.log",
            "/zookeeper/logs/zookeeper.log",
        ],
    },
}
```

### 5.2 Kafka Server Log Patterns

```bash
# Đọc log
tail -n 2000 /var/log/kafka/server.log
```

| Pattern | Mức độ | Ý nghĩa |
|---------|--------|---------|
| `ERROR` | WARNING+ | Lỗi chung, cần xem context |
| `FATAL` | CRITICAL | Lỗi nghiêm trọng, broker có thể crash |
| `[ReplicaFetcherThread]` + `Error` | CRITICAL | Replication lỗi |
| `Partition .* is already offline` | CRITICAL | Partition offline |
| `UnderReplicatedPartitions` + số tăng | WARNING | Replication đang lag |
| `kafka.common.NotLeaderOrFollowerException` | WARNING | Leader election đang xảy ra |
| `LeaderNotAvailableException` | WARNING | Leader chưa bầu xong |
| `OutOfMemoryError` | CRITICAL | JVM heap exhausted |
| `java.lang.OutOfMemoryError: GC overhead limit exceeded` | CRITICAL | GC quá tải |
| `Failed to send controller notification` | CRITICAL | Controller communication error |
| `Closing socket connection` nhiều | WARNING | Connection issues từ producers/consumers |
| `Incrementing broker epoch` | INFO | Controller election |
| `[Controller id=\d+]` + `ResignedAsController` | WARNING | Controller resignation |
| `ERROR.*log directory.*offline` | CRITICAL | Log directory lỗi (disk issue) |
| `Stopped fetcher.*due to error` | CRITICAL | Replication stopped |
| `New leader is \d+` | INFO | Leader election hoàn thành |
| `Starting controlled shutdown` | INFO | Planned shutdown |
| `Shutdown completed` | INFO | Broker shutdown |
| `[KafkaServer id=\d+] started` | INFO | Broker startup |
| `kafka.common.InvalidReplicationFactorException` | WARNING | Không đủ broker cho RF |
| `Disk is full` hoặc `No space left` | CRITICAL | Disk đầy |
| `ERROR.*Authentication failed` | WARNING | Authentication issues |
| `WARN.*ISR.*shrunk` | WARNING | ISR đang giảm |
| `WARN.*ISR.*expanded` | INFO | ISR đang recover |

### 5.3 Kafka Controller Log Patterns

```bash
tail -n 1000 /var/log/kafka/controller.log
```

| Pattern | Mức độ | Ý nghĩa |
|---------|--------|---------|
| `Broker.*registered` | INFO | Broker join cluster |
| `Broker.*unregistered` / `died` | WARNING | Broker leave cluster |
| `Elected as the controller` | INFO | Controller election |
| `Controller deactivated` | WARNING | Controller fail-over |
| `ERROR` trong controller | CRITICAL | Controller lỗi |
| `Partition reassignment` | INFO | Partition đang di chuyển |
| `Preferred leader election` | INFO | Leader rebalancing |

### 5.4 Zookeeper Log Patterns

```bash
tail -n 1000 /var/log/zookeeper/zookeeper.log
```

| Pattern | Mức độ | Ý nghĩa |
|---------|--------|---------|
| `LOOKING` | WARNING | Node đang tìm leader |
| `LEADING` | INFO | Node là leader |
| `FOLLOWING` | INFO | Node là follower |
| `Unexpected exception` | WARNING | ZK exception |
| `too many connections from` | WARNING | Connection limit |
| `Session expired` nhiều | WARNING | Client sessions hết hạn |
| `Connection refused` | CRITICAL | ZK không nhận connection |
| `ERROR.*IOException` | WARNING | IO lỗi |
| `Election took` + thời gian dài | WARNING | Election chậm |
| `WARN.*Cannot open channel to X` | CRITICAL | ZK nodes không communicate |
| `quorum.*lost` | CRITICAL | Mất quorum |

---

## 6. Server Health Integration

### 6.1 Metrics OS đặc biệt quan trọng cho Kafka

| OS Metric | Ảnh hưởng Kafka | Mức độ |
|-----------|----------------|--------|
| `disk_io_util_percent` (log disk) | Kafka ghi log liên tục — disk saturation = high produce latency | 🔴 Rất cao |
| `disk_io_await_ms` | Fsync latency → produce latency trực tiếp | 🔴 Rất cao |
| `disk_used_percent` (log partition) | Disk đầy → broker dừng accept messages | 🔴 Rất cao |
| `net_bandwidth_out_mbps` | Replication + consumer fetch bandwidth | 🔴 Rất cao |
| `net_bandwidth_in_mbps` | Producer ingest bandwidth | 🟠 Cao |
| `ram_available_mb` | Page cache size → read performance | 🟠 Cao |
| `cpu_usage_percent` | Message processing, compression | 🟡 Trung bình |
| `cpu_iowait_percent` | Disk I/O wait | 🔴 Rất cao |
| `open_file_descriptors` | Kafka mở nhiều file (log segments) | 🟠 Cao |
| `net_packet_drop_rate` | Replication errors, consumer disconnects | 🟠 Cao |

### 6.2 OS↔Kafka Correlation Rules

```python
KAFKA_CORRELATION_RULES = [
    CorrelationRule(
        name="disk_util_causes_produce_latency",
        condition=lambda s, k: (
            s.disk_io_util_percent > 70 and
            k.produce_latency_p99_ms > 500
        ),
        correlation=OSKafkaCorrelation(
            os_issue="Disk utilization cao (>70%)",
            kafka_symptom="Produce latency P99 > 500ms",
            correlation_type="LIKELY_CAUSE",
            explanation="Kafka ghi log liên tục — disk bão hòa → fsync chậm → "
                       "producer phải chờ ack → latency tăng. Đây là storage issue.",
            recommended_layer="OS",
        )
    ),
    CorrelationRule(
        name="disk_full_causes_broker_stop",
        condition=lambda s, k: (
            any(p.used_percent > 85 for p in s.disk_partitions
                if "/kafka" in p.mount or "/data" in p.mount) and
            k.failed_produce_requests_per_sec > 0
        ),
        correlation=OSKafkaCorrelation(
            os_issue="Disk Kafka data directory sắp đầy (>85%)",
            kafka_symptom="Failed produce requests xuất hiện",
            correlation_type="LIKELY_CAUSE",
            explanation="Kafka cần space để ghi log segments — disk đầy → "
                       "broker reject produce requests → producers nhận error.",
            recommended_layer="OS",
        )
    ),
    CorrelationRule(
        name="network_saturation_causes_replication_lag",
        condition=lambda s, k: (
            s.net_bandwidth_out_mbps > s.net_capacity_mbps * 0.8 and
            k.under_replicated_partitions > 0
        ),
        correlation=OSKafkaCorrelation(
            os_issue="Network bandwidth gần bão hòa (>80%)",
            kafka_symptom="Under-replicated partitions xuất hiện",
            correlation_type="LIKELY_CAUSE",
            explanation="Kafka replication dùng network để sync data giữa brokers — "
                       "bandwidth thiếu → replica fetcher bị throttle → ISR shrink.",
            recommended_layer="OS",
        )
    ),
    CorrelationRule(
        name="low_pagecache_causes_high_read_latency",
        condition=lambda s, k: (
            s.ram_available_mb < 2048 and
            k.fetch_consumer_latency_p99_ms > 200
        ),
        correlation=OSKafkaCorrelation(
            os_issue="RAM available thấp (<2GB) — page cache bị thu hẹp",
            kafka_symptom="Consumer fetch latency cao",
            correlation_type="LIKELY_CAUSE",
            explanation="Kafka phụ thuộc vào OS page cache để serve consumer reads — "
                       "RAM thiếu → page cache nhỏ → nhiều disk reads → fetch chậm.",
            recommended_layer="OS",
        )
    ),
    CorrelationRule(
        name="high_fd_usage_causes_broker_issues",
        condition=lambda s, k: (
            s.open_file_descriptors_percent > 80 and
            k.failed_produce_requests_per_sec > 0
        ),
        correlation=OSKafkaCorrelation(
            os_issue="File descriptor usage cao (>80% of ulimit)",
            kafka_symptom="Failed produce/fetch requests",
            correlation_type="LIKELY_CAUSE",
            explanation="Kafka mở nhiều file descriptor (mỗi log segment = 1 FD) — "
                       "hết FD → broker không thể mở log file mới → lỗi.",
            recommended_layer="OS",
        )
    ),
]
```

---

## 7. Topology-specific Analysis

### 7.1 KRaft Cluster Analysis

```python
class KRaftAnalysis(BaseModel):
    controller_quorum_leader_id: int | None
    voters: list[int]                    # Broker IDs tham gia KRaft quorum
    observers: list[int]                 # Brokers không vote
    quorum_size: int
    quorum_healthy: bool
    last_committed_offset_lag: dict[int, int]  # broker_id → lag vs leader
    kraft_state: str                     # "Leader" | "Follower" | "Candidate"
```

### 7.2 Zookeeper-based Cluster Analysis

```python
class ZookeeperClusterAnalysis(BaseModel):
    zk_ensemble_size: int
    zk_healthy_nodes: int
    zk_leader: str | None               # Host của ZK leader
    zk_quorum_ok: bool                  # (healthy_nodes > ensemble_size / 2)
    kafka_broker_registrations: int     # Số brokers đã register với ZK
    kafka_controller_epoch: int
    zk_session_timeout_ms: int          # Kafka → ZK session timeout
```

### 7.3 Multi-DC Analysis (MirrorMaker2)

```python
class MirrorMaker2Analysis(BaseModel):
    source_cluster: str
    target_cluster: str
    mm2_connector_status: str           # "RUNNING" | "FAILED" | "PAUSED"
    replication_lag_per_topic: dict[str, int]  # topic → lag messages
    failed_topics: list[str]
    throughput_mbps: float | None
```

---

## 8. LangGraph Agent Flow

```
START
  │
  ▼
[detect_topology]
  │  Xác định: KRaft hay Zookeeper? Controller broker nào?
  │
  ▼
[collect_all_parallel]   ← TẤT CẢ BROKERS × BA KÊNH + ZK nodes (nếu có)
  │
  │  asyncio.gather:
  │  ├── broker_1: [jmx/jolokia_metrics, ssh_log, server_os]
  │  ├── broker_2: [jmx/jolokia_metrics, ssh_log, server_os]
  │  ├── broker_N: [jmx/jolokia_metrics, ssh_log, server_os]
  │  └── zk_nodes: [zk_4letter_cmds, ssh_log, server_os]  (nếu có)
  │
  ├──(all brokers unreachable)──► END (CLUSTER_DOWN)
  │
  ▼
[collect_consumer_groups]   ← Admin API: consumer group offsets
  │  (Chạy qua bất kỳ broker nào còn online)
  │
  ▼
[collect_topic_metadata]    ← Admin API: topics, partitions, ISR
  │
  ▼
[analyze_per_broker]        ← Per-broker threshold + log + OS correlation
  │
  ▼
[analyze_topology]          ← KRaft quorum / ZK ensemble / replication health
  │
  ▼
[analyze_consumer_groups]   ← Lag analysis, trend detection
  │
  ▼
[analyze_cluster_health]    ← Cross-broker patterns, overall status
  │
  ▼
[analyze_trends]
  │
  ▼
[llm_reasoning]             ← Prompt với full cluster context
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
class KafkaClusterAgentState(TypedDict):
    cluster_input: KafkaClusterInput

    # Per-broker data — key = broker host
    broker_jmx_metrics:   dict[str, KafkaBrokerMetrics]
    broker_log_analysis:  dict[str, KafkaLogAnalysis]
    broker_server_reports: dict[str, ServerHealthReport]
    broker_collection_errors: dict[str, list[str]]

    # Zookeeper data — key = zk host
    zk_metrics:           dict[str, ZookeeperMetrics]
    zk_log_analysis:      dict[str, KafkaLogAnalysis]
    zk_server_reports:    dict[str, ServerHealthReport]

    # Cluster-wide data
    consumer_groups:      list[ConsumerGroupDetail]
    topic_metadata:       TopicHealthSummary
    controller_broker_id: int | None
    detected_topology:    str

    # Analysis
    broker_issues:        dict[str, list[Issue]]
    cluster_issues:       list[ClusterIssue]
    replication_health:   KafkaReplicationHealth
    topology_analysis:    KafkaTopologyAnalysis
    os_correlations:      dict[str, list[OSKafkaCorrelation]]
    cross_broker_correlations: list[CrossBrokerCorrelation]
    trend_analysis:       KafkaTrendAnalysis | None

    # LLM output
    llm_analysis:         str
    recommendations:      list[Recommendation]
    cluster_status:       KafkaClusterStatus
    cluster_health_score: int

    # Final
    report:               KafkaClusterHealthReport | None
    error:                str | None
```

---

## 10. LLM Prompt — Kafka-aware

```python
KAFKA_SYSTEM_PROMPT = """
Bạn là chuyên gia vận hành Kafka trong môi trường Telco với kinh nghiệm xử lý
hàng triệu CDR/giây, billing events, network alarms.

Bạn nhận được thông tin từ BA nguồn cho mỗi broker:
1. JMX/Jolokia metrics — brokers, topics, partitions, consumer groups
2. Log file — server.log, controller.log
3. Server OS — CPU, RAM, Disk I/O, Network

NGUYÊN TẮC PHÂN TÍCH KAFKA TRONG TELCO:
- Consumer lag là KPI số một — lag tăng = downstream không xử lý kịp
- Under-replicated partitions = data loss risk nếu broker fail ngay lúc này
- Disk là bottleneck phổ biến nhất của Kafka — luôn kiểm tra trước
- Page cache (RAM) ảnh hưởng lớn đến consumer fetch performance
- Controller election storm = symptom của network/disk issues sâu hơn
- ZK session timeout = signal của GC pause hoặc network issues

QUAN TRỌNG: Chỉ đề xuất, KHÔNG tự thực thi. Trả lời bằng tiếng Việt.
"""
```

---

## 11. Cấu trúc thư mục

```
kafka-health-agent/
├── README.md
├── pyproject.toml
├── .env.example
│
├── src/
│   └── kafka_agent/
│       ├── __init__.py
│       │
│       ├── collectors/
│       │   ├── jolokia_client.py    # HTTP client cho Jolokia REST API
│       │   ├── admin_client.py      # Kafka AdminClient (consumer groups, topics)
│       │   ├── jmx_metrics.py       # JMX metric definitions (MBean paths)
│       │   └── zookeeper_client.py  # ZK 4-letter commands qua SSH
│       │
│       ├── log_collectors/
│       │   ├── ssh_client.py        # Tái dùng từ server-agent
│       │   ├── kafka_log.py         # Parse server.log, controller.log
│       │   └── zookeeper_log.py     # Parse ZK log
│       │
│       ├── server_collector/
│       │   └── adapter.py           # Tái dùng ServerCollector
│       │
│       ├── topology/
│       │   ├── detector.py          # Detect KRaft vs ZK, controller ID
│       │   ├── kraft_analyzer.py    # KRaft quorum analysis
│       │   ├── zk_analyzer.py       # ZK ensemble + Kafka-ZK analysis
│       │   └── consumer_analyzer.py # Consumer group lag analysis
│       │
│       ├── analyzer/
│       │   ├── thresholds.py
│       │   ├── log_patterns.py      # Kafka + ZK log patterns
│       │   ├── correlation.py       # OS↔Kafka correlation rules
│       │   └── cluster_analyzer.py
│       │
│       ├── agent/
│       │   ├── state.py
│       │   ├── prompts.py
│       │   └── graph.py
│       │
│       ├── models/
│       │   ├── input.py
│       │   ├── metrics.py           # KafkaBrokerMetrics, ZookeeperMetrics
│       │   ├── consumer_models.py   # ConsumerGroupDetail, ConsumerGroupLag
│       │   ├── topology_models.py   # KRaftAnalysis, ZKClusterAnalysis
│       │   ├── log_models.py
│       │   └── output.py
│       │
│       └── main.py
│
├── tests/
│   └── fixtures/
│       ├── mock_kafka_jmx.py
│       ├── mock_consumer_groups.py
│       ├── mock_kafka_logs.py
│       └── mock_server_reports.py
│
└── examples/
    ├── check_kraft_cluster.py
    ├── check_zk_cluster.py
    └── check_multiple_kafka_clusters.py
```

---

## 12. Dependencies

```toml
[project]
name = "kafka-health-agent"
version = "0.1.0"
requires-python = ">=3.11"

dependencies = [
    "pydantic>=2.7",
    "python-dotenv>=1.0",

    # Kafka Admin Client (consumer groups, topic metadata)
    "confluent-kafka>=2.4",          # C-based, nhanh nhất

    # Jolokia HTTP client (JMX metrics)
    "httpx>=0.27",                   # Async HTTP

    # SSH (log collection + ZK 4-letter commands + server OS)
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
| Broker down hoàn toàn | UNREACHABLE, tiếp tục check brokers khác. Report "broker_id offline" |
| Jolokia chưa deploy | Fallback SSH + kafka CLI tools (kafka-topics.sh, kafka-consumer-groups.sh) |
| Controller không có (0 ActiveControllerCount) | CRITICAL — cluster không thể elect partition leaders |
| Under-replicated > 0 | Luôn WARNING tối thiểu — data loss risk khi có broker fail |
| Offline partitions > 0 | Luôn CRITICAL — data đang không accessible |
| Consumer group "Dead" (không có member) | WARNING nếu vừa die, INFO nếu group đã empty lâu |
| Consumer lag tăng liên tục | Trend analysis → CRITICAL nếu lag tăng >10% mỗi phút |
| ZK quorum mất | CRITICAL cho ZK-based cluster — Kafka sẽ không tạo/xóa topic được |
| KRaft leader không elect được | CRITICAL — cluster partition |
| Disk log directory offline | CRITICAL — broker sẽ stop sớm |
| Nhiều brokers cùng restart | CrossBrokerCorrelation: GC storm hoặc ZK session timeout cascade |
| Consumer rebalancing kéo dài | WARNING — service bị interrupt trong khi rebalance |

---

## 14. Health Score

```
cluster_health_score = broker_avg × 0.40 + consumer_lag_score × 0.35 + replication_score × 0.25

replication_score:
  under_replicated = 0: 100
  under_replicated > 0:  60
  offline_partitions > 0: 0

consumer_lag_score:
  no critical lag groups: 100
  some warning lag:        75
  critical lag groups:     40
  dead consumer groups:    50 (tùy)

cluster_penalty:
  offline_partitions > 0:     × 0.5
  controller missing:         × 0.4
  ZK quorum lost:             × 0.3
  >50% brokers down:          × 0.2

Status:
  80-100 → HEALTHY
  60-79  → DEGRADED
  40-59  → CRITICAL
  0-39   → CRITICAL/PARTIAL_DOWN/DOWN
```

---

## 15. Output mẫu

```
╔══════════════════════════════════════════════════════════════════╗
║  KAFKA CLUSTER HEALTH REPORT                                     ║
║  PROD-CDR-KAFKA | KRaft Cluster (3 brokers)                     ║
║  2025-05-20 14:45:22 | Duration: 18.4s                          ║
╠══════════════════════════════════════════════════════════════════╣
║  STATUS: 🟡 DEGRADED | HEALTH SCORE: 61/100                     ║
╠══════════════════════════════════════════════════════════════════╣
║  🏗️  BROKER STATUS                                               ║
║  ├── Broker 1 @ 10.1.4.100  ✅ Controller | Msgs: 245k/s        ║
║  ├── Broker 2 @ 10.1.4.101  ✅ Follower   | Msgs: 198k/s        ║
║  └── Broker 3 @ 10.1.4.102  🟡 WARNING   | Disk I/O: 87%       ║
╠══════════════════════════════════════════════════════════════════╣
║  🔴 CLUSTER ISSUES                                               ║
║  Under-replicated partitions: 12 (topic: cdr-raw)               ║
║  → Broker 3 disk I/O 87% → replica fetcher chậm → ISR shrink   ║
╠══════════════════════════════════════════════════════════════════╣
║  📊 CONSUMER GROUP LAG (KPI CHÍNH)                               ║
║  🔴 billing-processor:  lag 89,234 (↗ tăng 2,000/phút) CRITICAL ║
║  🟡 fraud-detector:     lag 12,100 (→ ổn định)          WARNING  ║
║  ✅ cdr-archiver:       lag 234    (↘ đang giảm)          OK     ║
╠══════════════════════════════════════════════════════════════════╣
║  🖥️  OS CORRELATION                                              ║
║  Broker 3: Disk I/O 87% → Replica fetcher chậm                  ║
║  → ROOT CAUSE: Storage bottleneck, không phải Kafka config       ║
╠══════════════════════════════════════════════════════════════════╣
║  ĐỀ XUẤT                                                         ║
║  [1] 🔴 SA [OS] — Kiểm tra disk Broker 3 ngay                   ║
║  [2] 🔴 DBA [KAFKA] — Trigger preferred leader election          ║
║      kafka-leader-election.sh --bootstrap-server ...            ║
║  [3] 🟡 Điều tra billing-processor lag tăng                     ║
╚══════════════════════════════════════════════════════════════════╝
```

---

*Spec đủ để implement Kafka Health Check Agent Phase 1 với đầy đủ topology: KRaft, Zookeeper-based, Multi-DC. Ba kênh song song: JMX/Jolokia + SSH log + Server OS. Consumer group lag là KPI trọng tâm cho Telco.*
