"""Pydantic models — Redis health check."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

OverallStatus = Literal["HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"]
Severity = Literal["INFO", "WARNING", "CRITICAL"]


class CheckInput(BaseModel):
    """Body POST /check — BE forward từ CMDB.

    `cluster_mode=true` thì host:port là 1 node trong cluster — sẽ chạy CLUSTER NODES
    để discover full topology rồi probe từng node.
    """

    ci_id: int
    ci_code: str
    ci_name: str
    host: str
    port: int = 6379
    password: str | None = None
    username: str | None = None  # Redis 6 ACL
    db: int = 0
    cluster_mode: bool = False
    use_tls: bool = False
    timeout_seconds: int = Field(default=10, ge=1, le=60)
    slowlog_top: int = Field(default=10, ge=0, le=50)
    client_list_top: int = Field(default=10, ge=0, le=50)
    # Thresholds (warning trigger)
    max_used_memory_mb: int | None = None
    max_connected_clients: int | None = None
    max_evicted_keys_per_min: int | None = None


class Issue(BaseModel):
    severity: Severity
    category: str
    title: str
    message: str


class NodeSection(BaseModel):
    """1 phần thông tin Redis từ `INFO <section>`."""

    key: str  # vd "server", "clients", "memory"
    label: str
    ok: bool
    summary: str = ""
    details: dict[str, Any] = Field(default_factory=dict)


class SlowLogEntry(BaseModel):
    id: int
    timestamp: int
    duration_us: int
    command: str
    client: str | None = None


class ClientInfo(BaseModel):
    id: int | None = None
    addr: str | None = None
    name: str | None = None
    age_seconds: int | None = None
    idle_seconds: int | None = None
    db: int | None = None
    cmd: str | None = None
    flags: str | None = None


class NodeReport(BaseModel):
    """Health report cho 1 node Redis (trong cluster có nhiều node)."""

    host: str
    port: int
    role: str | None = None  # master/slave/sentinel
    reachable: bool
    error: str | None = None
    sections: list[NodeSection] = Field(default_factory=list)
    slowlog: list[SlowLogEntry] = Field(default_factory=list)
    clients: list[ClientInfo] = Field(default_factory=list)


class HealthReport(BaseModel):
    id: str
    ci_id: int
    ci_code: str
    ci_name: str
    checked_at: datetime
    duration_ms: int
    overall_status: OverallStatus
    health_score: int = Field(ge=0, le=100)
    cluster_mode: bool
    deployment: str  # STANDALONE | REPLICATION | CLUSTER | SENTINEL
    nodes: list[NodeReport] = Field(default_factory=list)
    issues: list[Issue] = Field(default_factory=list)
    # Summary tiện FE render khi không cần per-node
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
    node_count: int
    issue_count: int
    deployment: str


class ServiceHealth(BaseModel):
    status: Literal["ok"] = "ok"
    history_count: int


class CheckResponse(BaseModel):
    history_id: str
    report: HealthReport
