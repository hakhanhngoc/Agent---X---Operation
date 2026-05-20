"""OS↔DB correlation + cross-node patterns.

Heuristic rule-based (no ML). LLM sẽ extend phân tích này.
"""

from __future__ import annotations

from typing import Any

from ..models.correlation import CrossNodeCorrelation, OSDBCorrelation
from ..models.metrics import DBCurrentMetrics


def detect_os_db_correlations(
    node_host: str,
    db_metrics: DBCurrentMetrics,
    server_report: dict[str, Any] | None,
) -> list[OSDBCorrelation]:
    """Phát hiện correlation giữa OS metrics (server_report) và DB symptoms."""
    if not server_report:
        return []

    cur = server_report.get("current_metrics") or {}
    cpu = (cur.get("cpu") or {})
    ram = (cur.get("ram") or {})
    disk = (cur.get("disk") or {})

    corrs: list[OSDBCorrelation] = []

    cpu_pct = cpu.get("cpu_usage_percent")
    iowait = cpu.get("cpu_iowait_percent")
    ram_pct = ram.get("ram_used_percent")
    swap_pct = ram.get("swap_used_percent")

    # I/O wait cao → DB lag / lock wait dài
    if iowait is not None and iowait >= 20:
        lag = db_metrics.replication.lag_seconds
        if lag is not None and lag >= 60:
            corrs.append(OSDBCorrelation(
                severity="CRITICAL",
                node_host=node_host,
                os_issue=f"I/O wait cao: {iowait:.1f}%",
                db_symptom=f"Replication lag {lag:.0f}s",
                correlation_type="LIKELY_CAUSE",
                explanation=(
                    "Disk I/O bị bão hòa khiến apply WAL/binlog chậm — "
                    "đây nhiều khả năng là nguyên nhân gốc của lag"
                ),
                recommended_layer="OS",
            ))
        long_lock = db_metrics.locks.longest_wait_seconds
        if long_lock is not None and long_lock >= 30:
            corrs.append(OSDBCorrelation(
                severity="WARNING",
                node_host=node_host,
                os_issue=f"I/O wait cao: {iowait:.1f}%",
                db_symptom=f"Session chờ lock {long_lock:.0f}s",
                correlation_type="CONTRIBUTING_FACTOR",
                explanation="Disk chậm có thể làm transaction commit chậm → lock giữ lâu hơn",
                recommended_layer="BOTH",
            ))

    # RAM cạn → buffer pool nhỏ → cache hit thấp
    hit = db_metrics.cache.buffer_hit_ratio
    if ram_pct is not None and ram_pct >= 90 and hit is not None and hit < 95:
        corrs.append(OSDBCorrelation(
            severity="WARNING",
            node_host=node_host,
            os_issue=f"RAM used: {ram_pct:.1f}%",
            db_symptom=f"Buffer hit ratio thấp: {hit:.2f}%",
            correlation_type="LIKELY_CAUSE",
            explanation=(
                "OS thiếu RAM → DB buffer pool bị limit. "
                "Cân nhắc tăng RAM hoặc giảm shared_buffers/innodb_buffer_pool_size"
            ),
            recommended_layer="BOTH",
        ))

    # Swap usage → DB latency tăng
    if swap_pct is not None and swap_pct >= 20:
        corrs.append(OSDBCorrelation(
            severity="WARNING",
            node_host=node_host,
            os_issue=f"Swap sử dụng: {swap_pct:.1f}%",
            db_symptom="Latency DB sẽ tăng nếu memory bị swap-in/out",
            correlation_type="CONTRIBUTING_FACTOR",
            explanation="DB process bị swap → query latency tăng đột biến",
            recommended_layer="OS",
        ))

    # Disk partition đầy
    for p in disk.get("partitions") or []:
        used_pct = p.get("used_percent")
        if used_pct and used_pct >= 90:
            corrs.append(OSDBCorrelation(
                severity="CRITICAL",
                node_host=node_host,
                os_issue=f"Disk {p.get('mount_point')} đầy {used_pct:.0f}%",
                db_symptom="DB sẽ STOP nếu WAL/binlog không ghi được",
                correlation_type="LIKELY_CAUSE",
                explanation="Đĩa đầy là một trong những nguyên nhân hàng đầu gây DB down",
                recommended_layer="OS",
            ))

    return corrs


def detect_cross_node_patterns(
    server_reports: dict[str, dict[str, Any] | None],
) -> list[CrossNodeCorrelation]:
    """Tìm pattern OS giống nhau trên nhiều nodes."""
    valid = {h: r for h, r in server_reports.items() if r}
    if len(valid) < 2:
        return []

    correlations: list[CrossNodeCorrelation] = []

    def get_cpu(r):
        return ((r.get("current_metrics") or {}).get("cpu") or {}).get("cpu_usage_percent")

    def get_ram(r):
        return ((r.get("current_metrics") or {}).get("ram") or {}).get("ram_used_percent")

    cpu_spikes = [h for h, r in valid.items() if (get_cpu(r) or 0) >= 80]
    if len(cpu_spikes) == len(valid) and len(cpu_spikes) >= 2:
        correlations.append(CrossNodeCorrelation(
            severity="WARNING",
            affected_nodes=cpu_spikes,
            pattern="all_nodes_cpu_spike",
            explanation=(
                "Tất cả nodes đồng thời CPU >80%. Khả năng là shared resource: "
                "storage I/O, batch job global, hoặc broadcast traffic"
            ),
            likely_cause="shared_resource_contention",
        ))

    ram_issues = [h for h, r in valid.items() if (get_ram(r) or 0) >= 90]
    if 0 < len(ram_issues) < len(valid):
        correlations.append(CrossNodeCorrelation(
            severity="WARNING",
            affected_nodes=ram_issues,
            pattern="single_node_ram_issue",
            explanation=(
                "Chỉ một số nodes thiếu RAM — vấn đề đặc thù node, "
                "không phải cluster-wide. Kiểm tra memory leak / cấu hình khác biệt"
            ),
            likely_cause="node_specific_memory_pressure",
        ))

    return correlations
