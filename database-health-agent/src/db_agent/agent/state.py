"""LangGraph state cho cluster agent."""

from __future__ import annotations

from typing import Any, TypedDict

from ..models.correlation import CrossNodeCorrelation, OSDBCorrelation
from ..models.input import DatabaseClusterInput
from ..models.metrics import DBCurrentMetrics
from ..models.output import (
    ClusterIssue,
    ClusterStatus,
    DatabaseClusterHealthReport,
    Issue,
    LlmUsage,
    NodeHealthReport,
    Recommendation,
)
from ..models.topology_models import ReplicationHealth, TopologyAnalysis


class DBClusterAgentState(TypedDict, total=False):
    cluster_input: DatabaseClusterInput

    # Per-node data
    node_db_metrics: dict[str, DBCurrentMetrics]
    node_server_reports: dict[str, dict[str, Any] | None]
    node_collection_errors: dict[str, list[str]]

    # Detected
    detected_roles: dict[str, str]
    detected_topology: str

    # Per-node analysis
    node_issues: dict[str, list[Issue]]
    node_os_correlations: dict[str, list[OSDBCorrelation]]
    node_health_scores: dict[str, int]
    node_statuses: dict[str, str]

    # Cluster-level
    topology_analysis: TopologyAnalysis | None
    replication_health: ReplicationHealth | None
    cluster_issues: list[ClusterIssue]
    cross_node_correlations: list[CrossNodeCorrelation]

    # LLM
    llm_analysis: str
    recommendations: list[Recommendation]
    cluster_status: ClusterStatus
    cluster_health_score: int
    llm_usage: LlmUsage | None

    # Final
    report: DatabaseClusterHealthReport | None
    duration_seconds: float
