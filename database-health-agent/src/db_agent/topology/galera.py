"""Galera Cluster analyzer.

Đọc wsrep_* vars trên mỗi node, detect:
- cluster_size, primary_component, split_brain (cluster_conf_id khác nhau)
- per-node state, send/recv queue, flow control paused
- last_committed lag giữa các node
"""

from __future__ import annotations

from ..models.metrics import DBCurrentMetrics
from ..models.topology_models import GaleraClusterAnalysis, GaleraNodeDetail


def analyze_galera(
    node_metrics: dict[str, DBCurrentMetrics],
    expected_size: int | None = None,
    fc_warning: float = 0.05,
    fc_critical: float = 0.25,
) -> tuple[GaleraClusterAnalysis, list[str]]:
    """Trả (analysis, issues_summary).

    issues_summary là list các vấn đề ngắn để cluster aggregator dùng.
    """
    nodes: list[GaleraNodeDetail] = []
    cluster_name = None
    cluster_size = 0
    primary_component = True
    cluster_conf_ids: set[int] = set()
    last_committed: dict[str, int] = {}
    issues: list[str] = []

    for host, m in node_metrics.items():
        wsrep = m.topology_raw.get("wsrep") or {}
        if not wsrep:
            continue
        cluster_name = cluster_name or wsrep.get("wsrep_cluster_name")
        try:
            cluster_size = max(cluster_size, int(wsrep.get("wsrep_cluster_size") or 0))
        except (TypeError, ValueError):
            pass
        status = wsrep.get("wsrep_cluster_status", "")
        if status and status.lower() != "primary":
            primary_component = False
            issues.append(f"{host}: cluster_status={status} (không phải Primary)")
        try:
            cluster_conf_ids.add(int(wsrep.get("wsrep_cluster_conf_id") or 0))
        except (TypeError, ValueError):
            pass

        try:
            last_committed[host] = int(wsrep.get("wsrep_last_committed") or 0)
        except (TypeError, ValueError):
            last_committed[host] = 0

        fc = _safe_float(wsrep.get("wsrep_flow_control_paused"), 0.0)
        local_send = _safe_float(wsrep.get("wsrep_local_send_queue_avg"), 0.0)
        local_recv = _safe_float(wsrep.get("wsrep_local_recv_queue_avg"), 0.0)
        state = wsrep.get("wsrep_local_state_comment", "Unknown")
        ready = (wsrep.get("wsrep_ready", "").upper() == "ON")
        connected = (wsrep.get("wsrep_connected", "").upper() == "ON")

        nodes.append(
            GaleraNodeDetail(
                host=host,
                node_name=wsrep.get("wsrep_node_name"),
                state=state,
                status=status or "Unknown",
                local_send_queue_avg=local_send,
                local_recv_queue_avg=local_recv,
                flow_control_paused=fc,
                wsrep_ready=ready,
                wsrep_connected=connected,
                last_committed_seqno=last_committed[host],
            )
        )

        if fc >= fc_critical:
            issues.append(f"{host}: flow_control_paused={fc:.3f} (CRITICAL)")
        elif fc >= fc_warning:
            issues.append(f"{host}: flow_control_paused={fc:.3f} (WARNING)")
        if not ready:
            issues.append(f"{host}: wsrep_ready=OFF")
        if state and state != "Synced":
            issues.append(f"{host}: state={state}")

    # Lag seqno = max - mine
    if last_committed:
        max_seqno = max(last_committed.values())
        for n in nodes:
            n.lag_seqno = max(0, max_seqno - n.last_committed_seqno)

    # Split-brain: nếu có >1 cluster_conf_id distinct & all primary → split
    cluster_conf_ids.discard(0)
    split_brain = len(cluster_conf_ids) > 1 and primary_component
    if split_brain:
        issues.append("SPLIT-BRAIN: cluster_conf_id khác nhau giữa các nodes")

    flow_total = sum(n.flow_control_paused for n in nodes)
    quorum_ok = primary_component and (
        expected_size is None or cluster_size >= (expected_size // 2 + 1)
    )

    analysis = GaleraClusterAnalysis(
        cluster_name=cluster_name,
        cluster_size=cluster_size or len(nodes),
        expected_size=expected_size or len(nodes),
        quorum_ok=quorum_ok,
        primary_component=primary_component,
        split_brain_detected=split_brain,
        node_details=nodes,
        flow_control_paused_total=flow_total,
        cluster_conf_id=next(iter(cluster_conf_ids), None) if cluster_conf_ids else None,
        last_committed=last_committed,
    )
    return analysis, issues


def _safe_float(v, default: float) -> float:
    try:
        return float(v) if v is not None else default
    except (TypeError, ValueError):
        return default
