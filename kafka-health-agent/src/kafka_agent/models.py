"""Pydantic models — Kafka health check."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

OverallStatus = Literal["HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"]
Severity = Literal["INFO", "WARNING", "CRITICAL"]


class CheckInput(BaseModel):
    """Body POST /check — BE forward từ CMDB.

    bootstrap_servers: list "host:port". Nếu không truyền, fallback `host:port`.
    """

    ci_id: int
    ci_code: str
    ci_name: str
    bootstrap_servers: list[str] | None = None
    host: str | None = None
    port: int = 9092
    # SASL/SSL — tất cả optional
    security_protocol: str = "PLAINTEXT"  # PLAINTEXT/SSL/SASL_PLAINTEXT/SASL_SSL
    sasl_mechanism: str | None = None  # PLAIN/SCRAM-SHA-256/SCRAM-SHA-512
    sasl_username: str | None = None
    sasl_password: str | None = None
    ssl_check_hostname: bool = True
    timeout_seconds: int = Field(default=15, ge=1, le=120)
    # Limits
    topic_limit: int = Field(default=200, ge=1, le=2000)
    # Thresholds
    max_lag_warn: int = 10_000
    max_lag_critical: int = 100_000
    max_urp_warn: int = 0  # >0 = WARN
    max_offline_partitions: int = 0  # >0 = CRITICAL


class Issue(BaseModel):
    severity: Severity
    category: str
    title: str
    message: str


class BrokerInfo(BaseModel):
    node_id: int
    host: str
    port: int
    rack: str | None = None
    reachable: bool = True


class PartitionInfo(BaseModel):
    partition: int
    leader: int | None = None
    replicas: list[int] = Field(default_factory=list)
    isr: list[int] = Field(default_factory=list)
    under_replicated: bool = False
    offline: bool = False  # leader == -1


class TopicInfo(BaseModel):
    name: str
    partition_count: int
    replication_factor: int
    internal: bool = False
    partitions: list[PartitionInfo] = Field(default_factory=list)
    under_replicated: int = 0
    offline: int = 0


class ConsumerGroupLag(BaseModel):
    group_id: str
    state: str | None = None  # Stable/PreparingRebalance/Empty/...
    members: int = 0
    total_lag: int = 0
    max_lag: int = 0
    topics: list[str] = Field(default_factory=list)
    # Chi tiết per (topic, partition) — bounded để tránh response quá to
    per_partition: list[dict[str, Any]] = Field(default_factory=list)


class HealthReport(BaseModel):
    id: str
    ci_id: int
    ci_code: str
    ci_name: str
    checked_at: datetime
    duration_ms: int
    overall_status: OverallStatus
    health_score: int = Field(ge=0, le=100)

    cluster_id: str | None = None
    controller_id: int | None = None
    brokers: list[BrokerInfo] = Field(default_factory=list)
    topics: list[TopicInfo] = Field(default_factory=list)
    consumer_groups: list[ConsumerGroupLag] = Field(default_factory=list)
    issues: list[Issue] = Field(default_factory=list)
    # Tổng quan tiện FE
    summary: dict[str, Any] = Field(default_factory=dict)


class HistoryItem(BaseModel):
    id: str
    ci_id: int
    ci_code: str
    ci_name: str
    overall_status: OverallStatus
    health_score: int
    checked_at: datetime
    duration_ms: int
    broker_count: int
    topic_count: int
    consumer_group_count: int
    max_lag: int
    offline_partitions: int
    issue_count: int


class ServiceHealth(BaseModel):
    status: Literal["ok"] = "ok"
    history_count: int


class CheckResponse(BaseModel):
    history_id: str
    report: HealthReport
