"""So sánh CurrentMetrics với Thresholds → tạo list Issue."""

from __future__ import annotations

from ..models.metrics import CurrentMetrics
from ..models.output import Issue
from .thresholds import Thresholds


def _level(value: float, warn: float, critical: float) -> str | None:
    if value >= critical:
        return "CRITICAL"
    if value >= warn:
        return "WARNING"
    return None


class Analyzer:
    def __init__(self, thresholds: Thresholds) -> None:
        self.t = thresholds

    def analyze(self, m: CurrentMetrics) -> list[Issue]:
        issues: list[Issue] = []
        issues.extend(self._cpu(m))
        issues.extend(self._ram(m))
        issues.extend(self._disk(m))
        issues.extend(self._network(m))
        issues.extend(self._system(m))
        # Sort: CRITICAL → WARNING → INFO
        order = {"CRITICAL": 0, "WARNING": 1, "INFO": 2}
        issues.sort(key=lambda i: order.get(i.severity, 9))
        return issues

    # ------ CPU ------
    def _cpu(self, m: CurrentMetrics) -> list[Issue]:
        out: list[Issue] = []
        cpu = m.cpu
        if cpu.cpu_usage_percent is not None:
            lvl = _level(cpu.cpu_usage_percent, self.t.cpu_warning, self.t.cpu_critical)
            if lvl:
                ev = []
                if cpu.top_cpu_processes:
                    ev = [f"top: {p.command} pid={p.pid} {p.cpu_percent}%" for p in cpu.top_cpu_processes[:3]]
                out.append(
                    Issue(
                        severity=lvl,
                        category="CPU",
                        title=f"CPU usage {cpu.cpu_usage_percent:.1f}%",
                        detail=f"CPU usage cao {cpu.cpu_usage_percent:.1f}% — ngưỡng {self.t.cpu_critical}% critical",
                        metric_value=f"{cpu.cpu_usage_percent:.1f}%",
                        threshold=f">{self.t.cpu_warning}% warn / >{self.t.cpu_critical}% crit",
                        evidence=ev,
                    )
                )
        if cpu.cpu_iowait_percent is not None:
            lvl = _level(cpu.cpu_iowait_percent, self.t.iowait_warning, self.t.iowait_critical)
            if lvl:
                out.append(
                    Issue(
                        severity=lvl,
                        category="CPU",
                        title=f"CPU iowait {cpu.cpu_iowait_percent:.1f}%",
                        detail="Iowait cao — kiểm tra disk I/O bottleneck",
                        metric_value=f"{cpu.cpu_iowait_percent:.1f}%",
                        threshold=f">{self.t.iowait_warning}% warn",
                    )
                )
        if cpu.cpu_steal_percent is not None and cpu.cpu_steal_percent > self.t.steal_warning:
            lvl = "CRITICAL" if cpu.cpu_steal_percent > self.t.steal_critical else "WARNING"
            out.append(
                Issue(
                    severity=lvl,
                    category="CPU",
                    title=f"CPU steal {cpu.cpu_steal_percent:.1f}%",
                    detail="VM bị steal — hypervisor overcommitted",
                    metric_value=f"{cpu.cpu_steal_percent:.1f}%",
                    threshold=f">{self.t.steal_warning}%",
                )
            )
        # Load avg
        if cpu.cpu_load_avg_15m is not None and cpu.num_cpu_cores:
            limit_warn = cpu.num_cpu_cores * 0.8
            limit_crit = cpu.num_cpu_cores * 1.0
            if cpu.cpu_load_avg_15m >= limit_crit:
                lvl = "CRITICAL"
            elif cpu.cpu_load_avg_15m >= limit_warn:
                lvl = "WARNING"
            else:
                lvl = None
            if lvl:
                out.append(
                    Issue(
                        severity=lvl,
                        category="CPU",
                        title=f"Load avg 15m={cpu.cpu_load_avg_15m:.2f} (cores={cpu.num_cpu_cores})",
                        detail="Load 15m vượt threshold proportional theo số core",
                        metric_value=f"{cpu.cpu_load_avg_15m:.2f}",
                        threshold=f">{limit_warn:.1f} warn / >{limit_crit:.1f} crit",
                    )
                )
        return out

    # ------ RAM ------
    def _ram(self, m: CurrentMetrics) -> list[Issue]:
        out: list[Issue] = []
        r = m.ram
        if r.ram_used_percent is not None:
            lvl = _level(r.ram_used_percent, self.t.ram_warning, self.t.ram_critical)
            if lvl:
                ev = []
                if r.ram_available_mb is not None:
                    ev.append(f"available={r.ram_available_mb}MB")
                if r.swap_used_percent is not None:
                    ev.append(f"swap={r.swap_used_percent:.0f}%")
                if r.top_ram_processes:
                    ev.extend(
                        [f"top: {p.command} pid={p.pid} {p.mem_percent}%" for p in r.top_ram_processes[:3]]
                    )
                out.append(
                    Issue(
                        severity=lvl,
                        category="RAM",
                        title=f"RAM sử dụng {r.ram_used_percent:.1f}%",
                        detail="RAM gần cạn — nguy cơ OOM",
                        metric_value=f"{r.ram_used_percent:.1f}%",
                        threshold=f">{self.t.ram_warning}% warn / >{self.t.ram_critical}% crit",
                        evidence=ev,
                    )
                )
        if r.swap_used_percent is not None and r.swap_total_mb:
            lvl = _level(r.swap_used_percent, self.t.swap_warning, self.t.swap_critical)
            if lvl:
                out.append(
                    Issue(
                        severity=lvl,
                        category="RAM",
                        title=f"Swap dùng {r.swap_used_percent:.0f}%",
                        detail="Swap usage cao — performance degradation",
                        metric_value=f"{r.swap_used_percent:.0f}%",
                        threshold=f">{self.t.swap_warning}% warn",
                    )
                )
        if r.oom_kill_count > self.t.oom_critical_count:
            out.append(
                Issue(
                    severity="CRITICAL",
                    category="RAM",
                    title=f"OOM killer kích hoạt {r.oom_kill_count} lần",
                    detail="Kernel đã giết process do hết RAM nhiều lần",
                    metric_value=str(r.oom_kill_count),
                    threshold=f">{self.t.oom_critical_count}",
                )
            )
        elif r.oom_kill_count > self.t.oom_warning_count:
            out.append(
                Issue(
                    severity="WARNING",
                    category="RAM",
                    title=f"OOM killer kích hoạt {r.oom_kill_count} lần",
                    detail="Kernel đã giết process do hết RAM",
                    metric_value=str(r.oom_kill_count),
                    threshold=">0",
                )
            )
        return out

    # ------ DISK ------
    def _disk(self, m: CurrentMetrics) -> list[Issue]:
        out: list[Issue] = []
        for p in m.disk.partitions:
            if p.used_percent is not None:
                lvl = _level(p.used_percent, self.t.disk_warning, self.t.disk_critical)
                if lvl:
                    out.append(
                        Issue(
                            severity=lvl,
                            category="DISK",
                            title=f"Disk {p.mount_point} dùng {p.used_percent:.1f}%",
                            detail=f"Partition {p.mount_point} sắp đầy",
                            metric_value=f"{p.used_percent:.1f}%",
                            threshold=f">{self.t.disk_warning}% warn / >{self.t.disk_critical}% crit",
                            evidence=[
                                f"size={p.size_gb}GB used={p.used_gb}GB fs={p.filesystem}"
                            ],
                        )
                    )
            if p.inode_used_percent is not None:
                lvl = _level(p.inode_used_percent, self.t.inode_warning, self.t.inode_critical)
                if lvl:
                    out.append(
                        Issue(
                            severity=lvl,
                            category="DISK",
                            title=f"Inode {p.mount_point} dùng {p.inode_used_percent:.1f}%",
                            detail="Inode sắp cạn — không tạo được file mới dù còn dung lượng",
                            metric_value=f"{p.inode_used_percent:.1f}%",
                            threshold=f">{self.t.inode_warning}%",
                        )
                    )
        for io in m.disk.io_stats:
            if io.util_percent is not None:
                lvl = _level(io.util_percent, self.t.disk_util_warning, self.t.disk_util_critical)
                if lvl:
                    out.append(
                        Issue(
                            severity=lvl,
                            category="DISK",
                            title=f"Disk {io.device} %util {io.util_percent:.0f}%",
                            detail="Disk bão hoà I/O",
                            metric_value=f"{io.util_percent:.0f}%",
                            threshold=f">{self.t.disk_util_warning}%",
                        )
                    )
            if io.await_ms is not None and io.await_ms > self.t.disk_await_warning_ms:
                lvl = (
                    "CRITICAL"
                    if io.await_ms > self.t.disk_await_critical_ms
                    else "WARNING"
                )
                out.append(
                    Issue(
                        severity=lvl,
                        category="DISK",
                        title=f"Disk {io.device} await {io.await_ms:.0f}ms",
                        detail="Latency I/O cao",
                        metric_value=f"{io.await_ms:.0f}ms",
                        threshold=f">{self.t.disk_await_warning_ms}ms",
                    )
                )
        return out

    # ------ NETWORK ------
    def _network(self, m: CurrentMetrics) -> list[Issue]:
        out: list[Issue] = []
        for iface in m.network.interfaces:
            if iface.rx_errors > 100 or iface.tx_errors > 100:
                lvl = "CRITICAL"
            elif iface.rx_errors > 0 or iface.tx_errors > 0:
                lvl = "WARNING"
            else:
                lvl = None
            if lvl:
                out.append(
                    Issue(
                        severity=lvl,
                        category="NETWORK",
                        title=f"NIC {iface.name} có lỗi",
                        detail=f"rx_err={iface.rx_errors} tx_err={iface.tx_errors} rx_drop={iface.rx_drops}",
                        metric_value=f"err={iface.rx_errors + iface.tx_errors}",
                        threshold=">0",
                    )
                )
        if m.network.time_wait_connections is not None:
            tw = m.network.time_wait_connections
            if tw > self.t.time_wait_critical:
                out.append(
                    Issue(
                        severity="CRITICAL",
                        category="NETWORK",
                        title=f"TIME_WAIT cao: {tw}",
                        detail="Có thể cạn port. Cân nhắc tcp_tw_reuse",
                        metric_value=str(tw),
                        threshold=f">{self.t.time_wait_critical}",
                    )
                )
            elif tw > self.t.time_wait_warning:
                out.append(
                    Issue(
                        severity="WARNING",
                        category="NETWORK",
                        title=f"TIME_WAIT: {tw}",
                        detail="Số connection TIME_WAIT cao",
                        metric_value=str(tw),
                        threshold=f">{self.t.time_wait_warning}",
                    )
                )
        if m.network.close_wait_connections is not None:
            cw = m.network.close_wait_connections
            if cw > self.t.close_wait_critical:
                out.append(
                    Issue(
                        severity="CRITICAL",
                        category="NETWORK",
                        title=f"CLOSE_WAIT cao: {cw}",
                        detail="Application không close socket — nghi memory leak / FD leak",
                        metric_value=str(cw),
                        threshold=f">{self.t.close_wait_critical}",
                    )
                )
            elif cw > self.t.close_wait_warning:
                out.append(
                    Issue(
                        severity="WARNING",
                        category="NETWORK",
                        title=f"CLOSE_WAIT: {cw}",
                        detail="Số connection CLOSE_WAIT cao",
                        metric_value=str(cw),
                        threshold=f">{self.t.close_wait_warning}",
                    )
                )
        return out

    # ------ SYSTEM ------
    def _system(self, m: CurrentMetrics) -> list[Issue]:
        out: list[Issue] = []
        s = m.system
        if s.zombie_process_count > 0:
            out.append(
                Issue(
                    severity="WARNING",
                    category="PROCESS",
                    title=f"Có {s.zombie_process_count} zombie process",
                    detail="Process parent không reap — cần điều tra service liên quan",
                    metric_value=str(s.zombie_process_count),
                    threshold=">0",
                )
            )
        if s.open_file_descriptors and s.fd_limit:
            pct = s.open_file_descriptors * 100.0 / s.fd_limit
            if pct > 80:
                out.append(
                    Issue(
                        severity="WARNING" if pct < 95 else "CRITICAL",
                        category="SYSTEM",
                        title=f"FD usage {pct:.0f}% ({s.open_file_descriptors}/{s.fd_limit})",
                        detail="Sắp cạn file descriptor",
                        metric_value=f"{pct:.0f}%",
                        threshold=">80%",
                    )
                )
        if s.failed_systemd_services:
            out.append(
                Issue(
                    severity="WARNING",
                    category="SYSTEM",
                    title=f"{len(s.failed_systemd_services)} systemd service failed",
                    detail="Có service trong trạng thái failed",
                    metric_value=", ".join(s.failed_systemd_services[:5]),
                    threshold=">0",
                    evidence=s.failed_systemd_services,
                )
            )
        if s.system_clock_offset_sec is not None and s.system_clock_offset_sec > self.t.clock_offset_warning_sec:
            out.append(
                Issue(
                    severity="WARNING",
                    category="SYSTEM",
                    title=f"Clock offset {s.system_clock_offset_sec:.2f}s",
                    detail="Đồng hồ lệch — có thể gây vấn đề auth/cert",
                    metric_value=f"{s.system_clock_offset_sec:.2f}s",
                    threshold=f">{self.t.clock_offset_warning_sec}s",
                )
            )
        return out
