"""Topology-specific analysis models — populate theo loại topology.

Mỗi `TopologyAnalysis` chỉ có 1 field con được populate (tương ứng topology).
"""

from __future__ import annotations

from pydantic import BaseModel, Field


class ReplicationPair(BaseModel):
    source_host: str
    target_host: str
    lag_seconds: float | None = None
    status: str  # "OK" | "LAG" | "BROKEN"
    error_message: str | None = None


class ReplicationHealth(BaseModel):
    overall_status: str = "NOT_APPLICABLE"  # "OK" | "LAG" | "BROKEN" | "NOT_APPLICABLE"
    max_lag_seconds: float | None = None
    max_lag_node: str | None = None
    broken_pairs: list[ReplicationPair] = Field(default_factory=list)
    lagging_pairs: list[ReplicationPair] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Oracle RAC
# ---------------------------------------------------------------------------

class RACInstanceDetail(BaseModel):
    instance_name: str
    host: str
    status: str  # "OPEN" | "MOUNTED" | "DOWN"
    active_sessions: int | None = None
    cpu_usage_percent: float | None = None
    top_waits: list[str] = Field(default_factory=list)


class OracleRACAnalysis(BaseModel):
    cluster_name: str
    active_instances: int
    expected_instances: int
    instance_details: list[RACInstanceDetail] = Field(default_factory=list)
    interconnect_health: str = "UNKNOWN"  # "OK" | "DEGRADED" | "CRITICAL"
    interconnect_latency_ms: float | None = None
    gc_cr_block_latency_ms: float | None = None
    gc_current_block_latency_ms: float | None = None
    load_distribution: dict[str, float] = Field(default_factory=dict)
    load_imbalance_detected: bool = False
    top_cluster_waits: list[str] = Field(default_factory=list)
    voting_disk_status: str | None = None
    ocr_status: str | None = None


# ---------------------------------------------------------------------------
# Oracle Data Guard
# ---------------------------------------------------------------------------

class StandbyDetail(BaseModel):
    host: str
    standby_type: str  # "PHYSICAL" | "LOGICAL" | "SNAPSHOT"
    database_mode: str  # "MOUNT" | "READ ONLY" | "READ ONLY WITH APPLY"
    apply_mode: str | None = None
    apply_lag_seconds: float | None = None
    transport_lag_seconds: float | None = None
    status: str  # "SYNCHRONIZED" | "LAGGING" | "ERROR" | "DISCONNECTED"
    error_message: str | None = None
    datacenter: str | None = None


class OracleDataGuardAnalysis(BaseModel):
    protection_mode: str | None = None
    protection_level: str | None = None
    primary_host: str
    standby_details: list[StandbyDetail] = Field(default_factory=list)
    transport_status: str = "UNKNOWN"  # "OK" | "ERROR" | "STOPPED"
    apply_lag_seconds: float | None = None
    transport_lag_seconds: float | None = None
    fsfo_enabled: bool = False
    fsfo_target: str | None = None
    broker_status: str | None = None


# ---------------------------------------------------------------------------
# PostgreSQL Streaming Replication
# ---------------------------------------------------------------------------

class PGReplicaDetail(BaseModel):
    host: str
    application_name: str | None = None
    sync_state: str  # "sync" | "async" | "quorum"
    replay_lag_bytes: int | None = None
    replay_lag_seconds: float | None = None
    write_lag_seconds: float | None = None
    flush_lag_seconds: float | None = None
    state: str  # "streaming" | "catchup" | "backup" | "unknown"


class PGReplicationSlot(BaseModel):
    slot_name: str
    slot_type: str  # "physical" | "logical"
    active: bool
    wal_retained_bytes: int = 0
    lag_bytes: int | None = None


class PGReplicationAnalysis(BaseModel):
    primary_host: str | None = None
    replica_details: list[PGReplicaDetail] = Field(default_factory=list)
    wal_sender_count: int = 0
    wal_level: str | None = None
    replication_slots: list[PGReplicationSlot] = Field(default_factory=list)
    inactive_slots: int = 0
    patroni_cluster_status: str | None = None
    patroni_leader: str | None = None
    patroni_timeline: int | None = None


# ---------------------------------------------------------------------------
# MySQL / MariaDB replication
# ---------------------------------------------------------------------------

class MySQLReplicaDetail(BaseModel):
    host: str
    io_running: bool
    sql_running: bool
    seconds_behind_source: float | None = None
    last_io_error: str | None = None
    last_sql_error: str | None = None
    relay_log_space_mb: float | None = None
    executed_gtid_set: str | None = None
    retrieved_gtid_set: str | None = None


class MySQLReplicationAnalysis(BaseModel):
    topology_type: str  # "master_slave" | "master_master" | "group_replication"
    master_host: str | None = None
    replica_details: list[MySQLReplicaDetail] = Field(default_factory=list)
    group_replication_status: str | None = None
    group_members: list[dict] | None = None
    primary_member: str | None = None
    gtid_mode: str | None = None  # "OFF" | "ON" | "ON_PERMISSIVE"
    gtid_inconsistencies: list[str] = Field(default_factory=list)
    semisync_master_enabled: bool = False
    semisync_slave_enabled: bool = False


# ---------------------------------------------------------------------------
# Galera Cluster (MariaDB)
# ---------------------------------------------------------------------------

class GaleraNodeDetail(BaseModel):
    host: str
    node_name: str | None = None
    state: str  # "Synced" | "Donor/Desynced" | "Joined" | "Joining" | "Initialized"
    status: str  # "Primary" | "Non-Primary"
    local_send_queue_avg: float = 0.0
    local_recv_queue_avg: float = 0.0
    flow_control_paused: float = 0.0
    wsrep_ready: bool = False
    wsrep_connected: bool = False
    last_committed_seqno: int = 0
    lag_seqno: int = 0


class GaleraClusterAnalysis(BaseModel):
    cluster_name: str | None = None
    cluster_size: int = 0
    expected_size: int = 0
    quorum_ok: bool = False
    primary_component: bool = False
    split_brain_detected: bool = False
    node_details: list[GaleraNodeDetail] = Field(default_factory=list)
    flow_control_paused_total: float = 0.0
    avg_cert_deps_distance: float | None = None
    cluster_conf_id: int | None = None
    last_committed: dict[str, int] = Field(default_factory=dict)
    maxscale_status: str | None = None


# ---------------------------------------------------------------------------
# Top-level wrapper
# ---------------------------------------------------------------------------

class TopologyAnalysis(BaseModel):
    topology_type: str
    replication_healthy: bool = True
    replication_issues: list[str] = Field(default_factory=list)

    oracle_rac: OracleRACAnalysis | None = None
    oracle_dataguard: OracleDataGuardAnalysis | None = None
    pg_replication: PGReplicationAnalysis | None = None
    mysql_replication: MySQLReplicationAnalysis | None = None
    galera: GaleraClusterAnalysis | None = None
