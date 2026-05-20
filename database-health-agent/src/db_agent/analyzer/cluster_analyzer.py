"""Cluster-level aggregator.

Input: list per-node reports + topology analysis
Output: ClusterStatus + cluster_health_score + list ClusterIssue
"""

from __future__ import annotations

from ..models.input import TopologyType
from ..models.output import ClusterIssue, ClusterStatus, NodeHealthReport
from ..models.topology_models import (
    GaleraClusterAnalysis,
    ReplicationHealth,
    TopologyAnalysis,
)


def aggregate_cluster(
    node_reports: list[NodeHealthReport],
    topology: TopologyType,
    topology_analysis: TopologyAnalysis | None,
    replication_health: ReplicationHealth | None,
    expected_node_count: int | None,
) -> tuple[ClusterStatus, int, list[ClusterIssue]]:
    total = len(node_reports)
    available = sum(1 for n in node_reports if n.node_status != "UNREACHABLE")
    expected = expected_node_count or total

    cluster_issues: list[ClusterIssue] = []

    # Missing nodes
    if expected_node_count and available < expected_node_count:
        missing = expected_node_count - available
        cluster_issues.append(ClusterIssue(
            severity="CRITICAL",
            category="TOPOLOGY",
            title=f"Cluster thiếu {missing} node",
            detail=f"Expected {expected_node_count} nodes, chỉ thấy {available}",
            affected_nodes=[n.node_host for n in node_reports if n.node_status == "UNREACHABLE"],
        ))

    # Replication broken
    if replication_health:
        if replication_health.overall_status == "BROKEN":
            for p in replication_health.broken_pairs:
                cluster_issues.append(ClusterIssue(
                    severity="CRITICAL",
                    category="REPLICATION",
                    title=f"Replication BROKEN: {p.source_host} → {p.target_host}",
                    detail=p.error_message or "Replication thread dừng / state khác streaming",
                    affected_nodes=[p.source_host, p.target_host],
                ))
        elif replication_health.overall_status == "LAG":
            for p in replication_health.lagging_pairs:
                lag_str = f"{p.lag_seconds:.0f}s" if p.lag_seconds else "?"
                cluster_issues.append(ClusterIssue(
                    severity="CRITICAL" if p.status == "LAG_CRITICAL" else "WARNING",
                    category="REPLICATION",
                    title=f"Replication lag: {p.source_host} → {p.target_host} ({lag_str})",
                    detail="Replica đang lag — RPO bị ảnh hưởng",
                    affected_nodes=[p.target_host],
                ))

    # Galera split-brain & quorum
    data_loss_risk = False
    if topology_analysis and topology_analysis.galera:
        g: GaleraClusterAnalysis = topology_analysis.galera
        if g.split_brain_detected:
            data_loss_risk = True
            cluster_issues.append(ClusterIssue(
                severity="CRITICAL",
                category="SPLIT_BRAIN",
                title="Galera SPLIT-BRAIN phát hiện",
                detail="Các nodes có cluster_conf_id khác nhau và đều cho là Primary",
                affected_nodes=[n.host for n in g.node_details],
            ))
        if not g.quorum_ok:
            cluster_issues.append(ClusterIssue(
                severity="CRITICAL",
                category="QUORUM",
                title="Galera mất quorum",
                detail=f"Cluster size {g.cluster_size}/{g.expected_size} — không đủ majority",
            ))

    # Score
    if available == 0:
        score = 0
    else:
        avg_node_score = sum(n.node_health_score for n in node_reports) / max(1, total)
        penalty = 1.0
        if any(n.node_status == "WARNING" for n in node_reports):
            penalty = min(penalty, 0.9)
        if any(n.node_status == "CRITICAL" for n in node_reports):
            penalty = min(penalty, 0.7)
        if any(n.node_status == "UNREACHABLE" for n in node_reports):
            penalty = min(penalty, 0.6)
        if replication_health:
            if replication_health.overall_status == "BROKEN":
                penalty = min(penalty, 0.5)
            elif replication_health.overall_status == "LAG":
                penalty = min(penalty, 0.85)
        if data_loss_risk:
            penalty = min(penalty, 0.1)
        score = int(avg_node_score * penalty)

    # Status
    if available == 0:
        status_val = "DOWN"
    elif data_loss_risk and topology_analysis and topology_analysis.galera \
            and topology_analysis.galera.split_brain_detected:
        status_val = "SPLIT_BRAIN"
    elif available < total:
        status_val = "PARTIAL_DOWN" if available >= max(1, expected // 2 + 1) else "CRITICAL"
    elif score >= 80:
        status_val = "HEALTHY"
    elif score >= 60:
        status_val = "DEGRADED"
    else:
        status_val = "CRITICAL"

    quorum_ok = None
    if topology_analysis and topology_analysis.galera:
        quorum_ok = topology_analysis.galera.quorum_ok

    impact = _service_impact(status_val, available, total, replication_health)

    return (
        ClusterStatus(
            status=status_val,  # type: ignore[arg-type]
            available_nodes=available,
            total_nodes=total,
            quorum_ok=quorum_ok,
            data_loss_risk=data_loss_risk,
            service_impact=impact,
        ),
        score,
        cluster_issues,
    )


def _service_impact(status: str, avail: int, total: int, repl: ReplicationHealth | None) -> str:
    if status == "DOWN":
        return "Toàn bộ cluster không phục vụ — dịch vụ DỪNG"
    if status == "SPLIT_BRAIN":
        return "Cluster bị split — có nguy cơ mất dữ liệu. Ngừng writes ngay"
    if status == "PARTIAL_DOWN":
        return f"Chỉ còn {avail}/{total} node — cluster vẫn phục vụ nhưng giảm khả năng"
    if repl and repl.overall_status == "BROKEN":
        return "Replication đã đứt — failover không an toàn, RPO bị ảnh hưởng"
    if repl and repl.overall_status == "LAG":
        return "Replication đang lag — failover có thể mất data"
    if status == "DEGRADED":
        return "Cluster phục vụ nhưng có cảnh báo cần xử lý"
    if status == "HEALTHY":
        return "Cluster hoạt động bình thường"
    return "Cần điều tra"
