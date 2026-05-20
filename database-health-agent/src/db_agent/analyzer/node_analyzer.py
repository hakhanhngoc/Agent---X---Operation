"""Per-node analyzer — check threshold cho 1 node.

Trả về list Issue. Node-level score tính từ severity counts.
"""

from __future__ import annotations

from ..models.metrics import DBCurrentMetrics
from ..models.output import Issue
from .thresholds import DBThresholds


def analyze_node(metrics: DBCurrentMetrics, t: DBThresholds) -> list[Issue]:
    issues: list[Issue] = []

    # Connections
    used = metrics.sessions.connections_used_percent
    if used is not None:
        if used >= t.conn_used_critical:
            issues.append(Issue(
                severity="CRITICAL",
                category="CONNECTIONS",
                title=f"Connections usage cao: {used}%",
                detail=(
                    f"Đang dùng {metrics.sessions.total_sessions}/"
                    f"{metrics.sessions.max_connections} connections"
                ),
                metric_value=f"{used}%",
                threshold=f">={t.conn_used_critical}%",
            ))
        elif used >= t.conn_used_warning:
            issues.append(Issue(
                severity="WARNING",
                category="CONNECTIONS",
                title=f"Connections usage tăng: {used}%",
                detail=(
                    f"Đang dùng {metrics.sessions.total_sessions}/"
                    f"{metrics.sessions.max_connections} connections"
                ),
                metric_value=f"{used}%",
                threshold=f">={t.conn_used_warning}%",
            ))

    # Blocked sessions
    blocked = metrics.sessions.blocked_sessions
    if blocked is not None:
        if blocked >= t.blocked_sessions_critical:
            issues.append(Issue(
                severity="CRITICAL",
                category="LOCKS",
                title=f"Nhiều session bị block: {blocked}",
                detail="Có thể đang có lock chain dài — kiểm tra blocking query",
                metric_value=str(blocked),
                threshold=f">={t.blocked_sessions_critical}",
            ))
        elif blocked >= t.blocked_sessions_warning:
            issues.append(Issue(
                severity="WARNING",
                category="LOCKS",
                title=f"Session bị block: {blocked}",
                detail="Theo dõi, có thể là lock contention tạm thời",
                metric_value=str(blocked),
                threshold=f">={t.blocked_sessions_warning}",
            ))

    # Buffer hit ratio
    hit = metrics.cache.buffer_hit_ratio
    if hit is not None:
        if hit < t.buffer_hit_critical:
            issues.append(Issue(
                severity="CRITICAL",
                category="CACHE",
                title=f"Buffer hit ratio thấp: {hit:.2f}%",
                detail="Workload chủ yếu đọc từ disk — tăng buffer pool hoặc tối ưu query",
                metric_value=f"{hit:.2f}%",
                threshold=f"<{t.buffer_hit_critical}%",
            ))
        elif hit < t.buffer_hit_warning:
            issues.append(Issue(
                severity="WARNING",
                category="CACHE",
                title=f"Buffer hit ratio giảm: {hit:.2f}%",
                detail="Có thể là indicator của memory pressure",
                metric_value=f"{hit:.2f}%",
                threshold=f"<{t.buffer_hit_warning}%",
            ))

    # Lock waits
    longest = metrics.locks.longest_wait_seconds
    if longest is not None:
        if longest >= t.lock_wait_critical_sec:
            issues.append(Issue(
                severity="CRITICAL",
                category="LOCKS",
                title=f"Có session chờ lock {longest:.0f}s",
                detail="Session đợi lock quá lâu — có thể cần kill blocking session",
                metric_value=f"{longest:.0f}s",
                threshold=f">={t.lock_wait_critical_sec}s",
            ))
        elif longest >= t.lock_wait_warning_sec:
            issues.append(Issue(
                severity="WARNING",
                category="LOCKS",
                title=f"Session chờ lock {longest:.0f}s",
                detail="Cần điều tra",
                metric_value=f"{longest:.0f}s",
                threshold=f">={t.lock_wait_warning_sec}s",
            ))

    # Replication lag (perspective node này, nếu là replica)
    repl = metrics.replication
    if repl.lag_seconds is not None:
        lag = repl.lag_seconds
        if lag >= t.repl_lag_critical_sec:
            issues.append(Issue(
                severity="CRITICAL",
                category="REPLICATION",
                title=f"Replication lag: {lag:.0f}s",
                detail=f"Node đang lag {lag:.0f}s so với upstream {repl.upstream_host or '?'}",
                metric_value=f"{lag:.0f}s",
                threshold=f">={t.repl_lag_critical_sec}s",
            ))
        elif lag >= t.repl_lag_warning_sec:
            issues.append(Issue(
                severity="WARNING",
                category="REPLICATION",
                title=f"Replication lag: {lag:.0f}s",
                detail=f"Lag so với upstream {repl.upstream_host or '?'}",
                metric_value=f"{lag:.0f}s",
                threshold=f">={t.repl_lag_warning_sec}s",
            ))

    # MySQL: IO/SQL thread stopped
    if repl.io_running is False:
        issues.append(Issue(
            severity="CRITICAL",
            category="REPLICATION",
            title="Slave IO thread đã dừng",
            detail=f"IO_Running=No. Last error: {repl.last_error or 'không có message'}",
            evidence=[repl.last_error or ""],
        ))
    if repl.sql_running is False:
        issues.append(Issue(
            severity="CRITICAL",
            category="REPLICATION",
            title="Slave SQL thread đã dừng",
            detail=f"SQL_Running=No. Last error: {repl.last_error or 'không có message'}",
            evidence=[repl.last_error or ""],
        ))

    # PG inactive replication slots
    for s in metrics.topology_raw.get("pg_replication_slots") or []:
        if not s.get("active"):
            wal_gb = (s.get("wal_retained_bytes") or 0) / 1024 / 1024 / 1024
            if wal_gb >= t.pg_slot_wal_critical_gb:
                issues.append(Issue(
                    severity="CRITICAL",
                    category="REPLICATION",
                    title=f"Inactive replication slot '{s.get('slot_name')}' giữ {wal_gb:.1f}GB WAL",
                    detail="Slot inactive giữ WAL → có thể làm đầy disk. Cần drop nếu slot không còn dùng",
                    metric_value=f"{wal_gb:.1f}GB",
                    threshold=f">={t.pg_slot_wal_critical_gb}GB",
                ))
            elif wal_gb >= t.pg_slot_wal_warning_gb:
                issues.append(Issue(
                    severity="WARNING",
                    category="REPLICATION",
                    title=f"Inactive replication slot '{s.get('slot_name')}' giữ {wal_gb:.1f}GB WAL",
                    detail="Theo dõi — cần plan drop slot nếu replica đã chết",
                    metric_value=f"{wal_gb:.1f}GB",
                    threshold=f">={t.pg_slot_wal_warning_gb}GB",
                ))

    # Galera (wsrep)
    wsrep = metrics.topology_raw.get("wsrep") or {}
    if wsrep:
        fc = _safe_float(wsrep.get("wsrep_flow_control_paused"), 0.0)
        if fc >= t.galera_fc_critical:
            issues.append(Issue(
                severity="CRITICAL",
                category="GALERA",
                title=f"Flow control paused: {fc:.3f}",
                detail="Cluster đang bị throttle — node chậm làm cả cluster chậm",
                metric_value=f"{fc:.3f}",
                threshold=f">={t.galera_fc_critical}",
            ))
        elif fc >= t.galera_fc_warning:
            issues.append(Issue(
                severity="WARNING",
                category="GALERA",
                title=f"Flow control paused: {fc:.3f}",
                detail="Throttling đang xảy ra",
                metric_value=f"{fc:.3f}",
                threshold=f">={t.galera_fc_warning}",
            ))
        state = wsrep.get("wsrep_local_state_comment", "")
        if state and state != "Synced":
            issues.append(Issue(
                severity="CRITICAL" if state == "Initialized" else "WARNING",
                category="GALERA",
                title=f"Galera state: {state}",
                detail="Node chưa Synced vào cluster",
            ))

    return issues


def _safe_float(v, default: float) -> float:
    try:
        return float(v) if v is not None else default
    except (TypeError, ValueError):
        return default


def node_score_from_issues(issues: list[Issue]) -> int:
    critical = sum(1 for i in issues if i.severity == "CRITICAL")
    warning = sum(1 for i in issues if i.severity == "WARNING")
    if critical >= 3:
        return 30
    if critical >= 1:
        return 55
    if warning >= 3:
        return 75
    if warning >= 1:
        return 88
    return 95


def node_status_from_issues(issues: list[Issue]) -> str:
    if any(i.severity == "CRITICAL" for i in issues):
        return "CRITICAL"
    if any(i.severity == "WARNING" for i in issues):
        return "WARNING"
    return "HEALTHY"
