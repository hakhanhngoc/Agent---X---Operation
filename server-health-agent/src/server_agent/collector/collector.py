"""Orchestrate SSH collection — chạy song song mọi command trên 1 server,
song song nhiều server qua asyncio.gather + Semaphore.
"""

from __future__ import annotations

import asyncio
import os
import time
from datetime import datetime, timezone

import structlog

from ..models.input import ServerInput
from ..models.metrics import (
    CpuMetrics,
    CurrentMetrics,
    DiskIoMetrics,
    DiskMetrics,
    DiskPartition,
    NetworkInterface,
    NetworkMetrics,
    ProcessInfo,
    RamMetrics,
    RawMetrics,
    SystemMetrics,
)
from .commands import ALL_COMMANDS
from .parser import PARSERS
from .ssh_client import AsyncSSHClient, SSHConnectError
from .windows import WINDOWS_HEALTH_SCRIPT, parse_windows_metrics

log = structlog.get_logger(__name__)


class ServerCollector:
    def __init__(self, max_concurrent: int | None = None) -> None:
        self.max_concurrent = max_concurrent or int(os.getenv("SSH_MAX_CONCURRENT", "20"))
        self._sem = asyncio.Semaphore(self.max_concurrent)

    async def collect_single(self, server: ServerInput) -> RawMetrics:
        t0 = time.perf_counter()
        errors: list[str] = []
        raw_outputs: dict[str, str] = {}

        try:
            async with AsyncSSHClient(server) as ssh:
                # Detect OS qua SSH banner — OpenSSH for Windows trả về
                # "SSH-2.0-OpenSSH_for_Windows_X.X", Linux chỉ "SSH-2.0-OpenSSH_X.X".
                banner = ""
                if ssh._conn is not None:
                    banner = (ssh._conn.get_extra_info("server_version", "") or "")
                is_windows = "windows" in banner.lower()
                log.info(
                    "collect_os_detect", server_ip=server.ip, banner=banner, is_windows=is_windows,
                )

                if is_windows:
                    # Windows: 1 PowerShell script duy nhất, parse block-based.
                    cr = await ssh.run_command(WINDOWS_HEALTH_SCRIPT, timeout=30)
                    raw_outputs["windows_health_script"] = cr.stdout
                    if cr.exit_code not in (0, -1):
                        errors.append(
                            f"windows_health: exit={cr.exit_code} stderr={cr.stderr[:200]}"
                        )
                    metrics, parse_warnings = parse_windows_metrics(cr.stdout)
                    errors.extend(parse_warnings)
                    return RawMetrics(
                        server_ip=server.ip,
                        hostname=server.hostname,
                        metrics=metrics,
                        raw_outputs=raw_outputs,
                        collection_errors=errors,
                        collected_at=_now_iso(),
                        duration_seconds=round(time.perf_counter() - t0, 3),
                    )

                # Linux path
                parsed: dict[str, object] = {}
                cmds = list(ALL_COMMANDS.values())
                results = await ssh.run_commands_parallel([c.cmd for c in cmds])
                for cmd_def, res in zip(cmds, results):
                    raw_outputs[cmd_def.name] = res.stdout
                    if res.exit_code != 0 and not res.stdout:
                        errors.append(f"{cmd_def.name}: exit={res.exit_code} stderr={res.stderr[:120]}")
                        continue
                    fn = PARSERS.get(cmd_def.parser)
                    if fn is None:
                        errors.append(f"{cmd_def.name}: missing parser {cmd_def.parser!r}")
                        continue
                    try:
                        parsed[cmd_def.name] = fn(res.stdout)
                    except Exception as e:  # parser bug — không crash collector
                        errors.append(f"{cmd_def.name}: parse error {e}")
        except SSHConnectError as e:
            return RawMetrics(
                server_ip=server.ip,
                hostname=server.hostname,
                collection_errors=[str(e)],
                collected_at=_now_iso(),
                duration_seconds=time.perf_counter() - t0,
            )

        metrics = _assemble(parsed)
        return RawMetrics(
            server_ip=server.ip,
            hostname=server.hostname,
            metrics=metrics,
            raw_outputs=raw_outputs,
            collection_errors=errors,
            collected_at=_now_iso(),
            duration_seconds=round(time.perf_counter() - t0, 3),
        )

    async def collect_multiple(self, servers: list[ServerInput]) -> list[RawMetrics]:
        """Chạy nhiều server song song với Semaphore giới hạn concurrent."""

        async def _bounded(s: ServerInput) -> RawMetrics:
            async with self._sem:
                return await self.collect_single(s)

        results = await asyncio.gather(*[_bounded(s) for s in servers], return_exceptions=True)
        normalized: list[RawMetrics] = []
        for s, r in zip(servers, results):
            if isinstance(r, Exception):
                normalized.append(
                    RawMetrics(
                        server_ip=s.ip,
                        hostname=s.hostname,
                        collection_errors=[f"Lỗi không bắt được: {r}"],
                        collected_at=_now_iso(),
                    )
                )
            else:
                normalized.append(r)
        return normalized


# =========================================================================
# Assemble parsed dict → CurrentMetrics
# =========================================================================


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _proc_list(rows: list[dict] | None) -> list[ProcessInfo]:
    if not rows:
        return []
    return [ProcessInfo(**r) for r in rows]


def _assemble(parsed: dict[str, object]) -> CurrentMetrics:
    cpu = CpuMetrics()
    ram = RamMetrics()
    disk = DiskMetrics()
    network = NetworkMetrics()
    system = SystemMetrics()

    # CPU
    la = parsed.get("load_avg") or {}
    if isinstance(la, dict):
        cpu.cpu_load_avg_1m = la.get("load_1m")
        cpu.cpu_load_avg_5m = la.get("load_5m")
        cpu.cpu_load_avg_15m = la.get("load_15m")
    np_val = parsed.get("nproc")
    if isinstance(np_val, int):
        cpu.num_cpu_cores = np_val
    cs = parsed.get("cpu_stat") or {}
    if isinstance(cs, dict):
        cpu.cpu_usage_percent = cs.get("cpu_usage_percent")
        cpu.cpu_iowait_percent = cs.get("cpu_iowait_percent")
        cpu.cpu_steal_percent = cs.get("cpu_steal_percent")
    # iostat -c fallback if /proc/stat delta missing
    if cpu.cpu_iowait_percent is None:
        ic = parsed.get("iostat_cpu") or {}
        if isinstance(ic, dict):
            cpu.cpu_iowait_percent = ic.get("iowait")
            cpu.cpu_steal_percent = ic.get("steal") or cpu.cpu_steal_percent
    cpu.top_cpu_processes = _proc_list(parsed.get("top_cpu_procs"))  # type: ignore[arg-type]

    # RAM
    fm = parsed.get("free_mem") or {}
    if isinstance(fm, dict):
        ram.ram_total_mb = fm.get("ram_total_mb")
        ram.ram_used_mb = fm.get("ram_used_mb")
        ram.ram_used_percent = fm.get("ram_used_percent")
        ram.ram_available_mb = fm.get("ram_available_mb")
        ram.ram_cached_mb = fm.get("ram_cached_mb")
        ram.swap_total_mb = fm.get("swap_total_mb")
        ram.swap_used_mb = fm.get("swap_used_mb")
        ram.swap_used_percent = fm.get("swap_used_percent")
    oc = parsed.get("oom_count")
    if isinstance(oc, int):
        ram.oom_kill_count = oc
    ram.top_ram_processes = _proc_list(parsed.get("top_ram_procs"))  # type: ignore[arg-type]

    # DISK
    parts = parsed.get("df_size") or []
    inodes = parsed.get("df_inode") or {}
    if isinstance(parts, list) and isinstance(inodes, dict):
        for p in parts:
            if not isinstance(p, dict):
                continue
            mp = p.get("mount_point", "")
            disk.partitions.append(
                DiskPartition(
                    mount_point=mp,
                    filesystem=p.get("filesystem"),
                    size_gb=p.get("size_gb"),
                    used_gb=p.get("used_gb"),
                    used_percent=p.get("used_percent"),
                    inode_used_percent=inodes.get(mp),
                )
            )
    io_rows = parsed.get("iostat_disk") or []
    if isinstance(io_rows, list):
        for r in io_rows:
            if not isinstance(r, dict):
                continue
            disk.io_stats.append(DiskIoMetrics(**r))

    # NETWORK — delta giữa 2 snapshot /proc/net/dev (1s)
    a = parsed.get("net_dev_1") or {}
    b = parsed.get("net_dev_2") or {}
    if isinstance(a, dict) and isinstance(b, dict):
        for iface, after in b.items():
            before = a.get(iface, {})
            if not before:
                continue
            rx_bytes_delta = max(0, after.get("rx_bytes", 0) - before.get("rx_bytes", 0))
            tx_bytes_delta = max(0, after.get("tx_bytes", 0) - before.get("tx_bytes", 0))
            network.interfaces.append(
                NetworkInterface(
                    name=iface,
                    rx_mbps=round(rx_bytes_delta * 8 / 1_000_000.0, 3),
                    tx_mbps=round(tx_bytes_delta * 8 / 1_000_000.0, 3),
                    rx_errors=after.get("rx_errs", 0),
                    tx_errors=after.get("tx_errs", 0),
                    rx_drops=after.get("rx_drop", 0),
                    tx_drops=after.get("tx_drop", 0),
                )
            )
    states = parsed.get("tcp_states") or {}
    if isinstance(states, dict):
        network.established_connections = states.get("ESTAB") or states.get("ESTABLISHED")
        network.time_wait_connections = states.get("TIME_WAIT") or states.get("TIME-WAIT")
        network.close_wait_connections = states.get("CLOSE_WAIT") or states.get("CLOSE-WAIT")

    # SYSTEM
    up = parsed.get("uptime")
    if isinstance(up, (int, float)):
        system.uptime_seconds = float(up)
    rb = parsed.get("who_reboot")
    if isinstance(rb, str):
        system.last_reboot_time = rb
    ps = parsed.get("ps_stat") or {}
    if isinstance(ps, dict):
        system.zombie_process_count = ps.get("zombie", 0)
        system.total_processes = ps.get("total")
    fd = parsed.get("fd_count") or {}
    if isinstance(fd, dict):
        system.open_file_descriptors = fd.get("allocated")
    ul = parsed.get("ulimit_n")
    if isinstance(ul, int):
        system.fd_limit = ul
    sysd = parsed.get("systemd_failed")
    if isinstance(sysd, list):
        system.failed_systemd_services = sysd
    co = parsed.get("clock_offset")
    if isinstance(co, (int, float)):
        system.system_clock_offset_sec = float(co)
    kv = parsed.get("kernel")
    if isinstance(kv, str):
        system.kernel_version = kv
    osi = parsed.get("os_release")
    if isinstance(osi, str):
        system.os_info = osi
    sl = parsed.get("syslog_errors")
    if isinstance(sl, list):
        system.last_syslog_errors = sl

    return CurrentMetrics(cpu=cpu, ram=ram, disk=disk, network=network, system=system)
