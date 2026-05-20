"""Output models — DatabaseClusterHealthReport.

Cấu trúc:
- Cluster-level: status, score, cluster_issues, topology_analysis, replication_health
- Node-level: list NodeHealthReport (per-node detail + issues + os_db_correlations)
- Cross-cutting: cross_node_correlations, recommendations, llm_analysis
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from .correlation import CrossNodeCorrelation, OSDBCorrelation
from .metrics import DBCurrentMetrics, DBLogAnalysis
from .topology_models import ReplicationHealth, TopologyAnalysis


class Issue(BaseModel):
    severity: Literal["CRITICAL", "WARNING", "INFO"]
    category: str
    title: str
    detail: str
    metric_value: str = ""
    threshold: str = ""
    evidence: list[str] = Field(default_factory=list)


class ClusterIssue(BaseModel):
    """Issue ở cấp cluster — không phải node-specific."""

    severity: Literal["CRITICAL", "WARNING", "INFO"]
    category: str  # "REPLICATION" | "TOPOLOGY" | "QUORUM" | "SPLIT_BRAIN" | ...
    title: str
    detail: str
    affected_nodes: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)


class Recommendation(BaseModel):
    priority: int
    scope: Literal["CLUSTER", "NODE", "OS"] = "NODE"
    target_node: str | None = None
    action: str
    reason: str
    risk_if_done: str
    risk_if_not_done: str
    rollback_plan: str
    layer: Literal["OS", "DB", "REPLICATION", "LOG_INVESTIGATION", "CLUSTER_CONFIG"] = "DB"
    requires_approval_level: str = "L2"  # "L1" | "L2" | "L3" | "DBA" | "SA"
    sql_commands: list[str] = Field(default_factory=list)
    os_commands: list[str] = Field(default_factory=list)
    requires_maintenance_window: bool = False


class ClusterStatus(BaseModel):
    status: Literal[
        "HEALTHY",
        "DEGRADED",
        "CRITICAL",
        "SPLIT_BRAIN",
        "PARTIAL_DOWN",
        "DOWN",
    ]
    available_nodes: int
    total_nodes: int
    quorum_ok: bool | None = None
    data_loss_risk: bool = False
    service_impact: str = ""


class NodeHealthReport(BaseModel):
    node_host: str
    node_name: str | None = None
    role: str  # role trong input
    detected_role: str | None = None
    role_mismatch: bool = False

    node_status: Literal["HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"]
    node_health_score: int = 100
    db_version: str | None = None

    # Ba nguồn dữ liệu
    db_metrics: DBCurrentMetrics | None = None
    log_analysis: DBLogAnalysis | None = None
    server_report: dict[str, Any] | None = None  # ServerHealthReport JSON (loose-coupled)

    issues: list[Issue] = Field(default_factory=list)
    os_db_correlations: list[OSDBCorrelation] = Field(default_factory=list)
    collection_errors: list[str] = Field(default_factory=list)


class LlmUsage(BaseModel):
    model: str | None = None
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    attempts: int = 0
    skipped: bool = False
    skip_reason: str | None = None  # "llm_disabled" | "all_unreachable" | "all_retries_failed"
    estimated_cost_usd: float | None = None


class DatabaseClusterHealthReport(BaseModel):
    cluster_name: str
    db_type: str
    topology: str
    environment: str
    check_timestamp: datetime
    check_duration_seconds: float

    # Cluster level
    cluster_status: ClusterStatus
    cluster_health_score: int  # 0-100
    cluster_issues: list[ClusterIssue] = Field(default_factory=list)

    # Node level
    node_reports: list[NodeHealthReport] = Field(default_factory=list)

    # Topology specific
    topology_analysis: TopologyAnalysis | None = None
    replication_health: ReplicationHealth | None = None

    # Cross-cutting
    cross_node_correlations: list[CrossNodeCorrelation] = Field(default_factory=list)
    os_db_correlations: list[OSDBCorrelation] = Field(default_factory=list)
    recommendations: list[Recommendation] = Field(default_factory=list)

    # LLM
    llm_analysis_summary: str = ""
    llm_usage: LlmUsage | None = None

    # Errors per node
    collection_errors: dict[str, list[str]] = Field(default_factory=dict)
