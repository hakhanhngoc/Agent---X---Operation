"""Windows health collector — pilot subset cho Windows Server 2019/2022/2025.

Khác `collector.py` (Linux full metrics), file này chỉ thu thập CPU%/RAM%/Disk%/
uptime/process count — đủ để threshold analysis có status HEALTHY/WARNING/CRITICAL
thay vì UNREACHABLE.

Network details (rx/tx mbps), iostat, journalctl errors, systemctl failed services
chưa support — Windows tương đương sẽ cần Get-Counter + Get-NetAdapterStatistics +
Get-EventLog, scope cho Phase sau.

Chạy 1 PowerShell script duy nhất qua 1 SSH channel — tránh OpenSSH MaxSessions.
"""

from __future__ import annotations

import re
from typing import Any

from ..models.metrics import (
    CpuMetrics,
    CurrentMetrics,
    DiskMetrics,
    DiskPartition,
    NetworkMetrics,
    RamMetrics,
    SystemMetrics,
)

# Marker phân block — khác chuỗi probe để dễ debug.
_M = "@@AGX_HEALTH@@"


WINDOWS_HEALTH_SCRIPT = r"""$ErrorActionPreference = 'SilentlyContinue'

function _M($k) { "@@AGX_HEALTH@@$k" }

_M 'cpu_usage_percent'
# Get-Counter trả 1 sample tức thì, không cần wait
try {
    $sample = (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 1).CounterSamples[0].CookedValue
    [int]([Math]::Round($sample))
} catch { '' }

_M 'cpu_cores'
$cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue
if ($cs) { $cs.NumberOfLogicalProcessors }

_M 'processor_queue'
try { (Get-Counter '\System\Processor Queue Length' -MaxSamples 1).CounterSamples[0].CookedValue } catch { '' }

_M 'mem'
$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
if ($os) {
    "total_kb=$($os.TotalVisibleMemorySize)"
    "free_kb=$($os.FreePhysicalMemory)"
    "swap_total_kb=$($os.TotalVirtualMemorySize)"
    "swap_free_kb=$($os.FreeVirtualMemory)"
}

_M 'disks'
Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" -ErrorAction SilentlyContinue | ForEach-Object {
    "$($_.DeviceID)|$($_.Size)|$($_.FreeSpace)"
}

_M 'uptime_seconds'
if ($os -and $os.LastBootUpTime) {
    [int64](((Get-Date) - $os.LastBootUpTime).TotalSeconds)
}

_M 'last_boot'
if ($os -and $os.LastBootUpTime) { $os.LastBootUpTime.ToString('o') }

_M 'process_count'
@(Get-Process -ErrorAction SilentlyContinue).Count

_M 'os_info'
if ($os) { "$($os.Caption) | $($os.Version) | build $($os.BuildNumber)" }

_M 'failed_services'
Get-Service -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Stopped' -and $_.StartType -eq 'Automatic' } | Select-Object -First 10 | ForEach-Object { $_.Name }

_M 'recent_event_errors'
# Tail 5 dòng error gần nhất từ System log — bỏ qua nếu access denied.
try {
    Get-WinEvent -LogName System -MaxEvents 5 -ErrorAction Stop |
        Where-Object { $_.LevelDisplayName -eq 'Error' } |
        ForEach-Object { "$($_.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')) [$($_.ProviderName)] $($_.Message.Split(""`n"")[0])" }
} catch { }

_M 'END'
"""


def _parse_blocks(output: str) -> dict[str, str]:
    """Tách output theo marker — clone từ probe._parse_blocks."""
    pattern = re.compile(rf"^{re.escape(_M)}(\w+)\s*$", re.MULTILINE)
    blocks: dict[str, str] = {}
    last_key: str | None = None
    last_pos = 0
    for m in pattern.finditer(output):
        if last_key is not None:
            blocks[last_key] = output[last_pos:m.start()].rstrip("\n").strip()
        last_key = m.group(1)
        last_pos = m.end()
    if last_key is not None and last_key != "END":
        blocks[last_key] = output[last_pos:].rstrip("\n").strip()
    return blocks


def _parse_int(text: str) -> int | None:
    if not text:
        return None
    m = re.search(r"-?\d+", text)
    return int(m.group(0)) if m else None


def _parse_float(text: str) -> float | None:
    if not text:
        return None
    m = re.search(r"-?\d+(?:\.\d+)?", text)
    return float(m.group(0)) if m else None


def _kv_block(block: str) -> dict[str, str]:
    """Parse 'key=value' lines → dict."""
    out: dict[str, str] = {}
    for line in block.splitlines():
        line = line.strip()
        if "=" in line:
            k, _, v = line.partition("=")
            out[k.strip()] = v.strip()
    return out


def parse_windows_metrics(stdout: str) -> tuple[CurrentMetrics, list[str]]:
    """Parse output script PowerShell → CurrentMetrics + danh sách warning."""
    warnings: list[str] = []
    blocks = _parse_blocks(stdout)

    # CPU
    cpu = CpuMetrics()
    cpu.cpu_usage_percent = _parse_float(blocks.get("cpu_usage_percent", ""))
    cpu.num_cpu_cores = _parse_int(blocks.get("cpu_cores", ""))
    # Windows không có load_avg — dùng queue_length làm load_1m proxy nếu có
    queue = _parse_float(blocks.get("processor_queue", ""))
    if queue is not None:
        cpu.cpu_load_avg_1m = queue

    # RAM (Win32_OperatingSystem trả KB)
    ram = RamMetrics()
    mem = _kv_block(blocks.get("mem", ""))
    total_kb = _parse_int(mem.get("total_kb", ""))
    free_kb = _parse_int(mem.get("free_kb", ""))
    if total_kb and free_kb is not None:
        ram.ram_total_mb = total_kb // 1024
        used_kb = max(0, total_kb - free_kb)
        ram.ram_used_mb = used_kb // 1024
        ram.ram_available_mb = free_kb // 1024
        if total_kb > 0:
            ram.ram_used_percent = round((used_kb / total_kb) * 100, 2)
    # Swap (Windows pagefile + RAM = TotalVirtualMemorySize)
    sw_total = _parse_int(mem.get("swap_total_kb", ""))
    sw_free = _parse_int(mem.get("swap_free_kb", ""))
    if sw_total and sw_free is not None:
        # Windows: virtual = physical + pagefile. Trừ physical để ra pagefile thuần.
        page_total = max(0, sw_total - (total_kb or 0))
        page_used = max(0, (sw_total - sw_free) - ((total_kb or 0) - (free_kb or 0)))
        if page_total > 0:
            ram.swap_total_mb = page_total // 1024
            ram.swap_used_mb = page_used // 1024
            ram.swap_used_percent = round((page_used / page_total) * 100, 2)

    # DISK (Win32_LogicalDisk trả bytes)
    disk = DiskMetrics()
    for line in blocks.get("disks", "").splitlines():
        parts = line.strip().split("|")
        if len(parts) != 3:
            continue
        mp, size_s, free_s = parts
        try:
            size_b = int(size_s)
            free_b = int(free_s)
            if size_b <= 0:
                continue
            used_b = max(0, size_b - free_b)
            disk.partitions.append(
                DiskPartition(
                    mount_point=mp,
                    filesystem="NTFS",
                    size_gb=round(size_b / (1024 ** 3), 2),
                    used_gb=round(used_b / (1024 ** 3), 2),
                    used_percent=round((used_b / size_b) * 100, 2),
                )
            )
        except (ValueError, ZeroDivisionError):
            continue

    # NETWORK — chưa support trên Windows ở Phase này
    network = NetworkMetrics()

    # SYSTEM
    system = SystemMetrics()
    uptime = _parse_int(blocks.get("uptime_seconds", ""))
    if uptime is not None and uptime >= 0:
        system.uptime_seconds = float(uptime)
    last_boot = blocks.get("last_boot", "").strip()
    if last_boot:
        system.last_reboot_time = last_boot
    pcount = _parse_int(blocks.get("process_count", ""))
    if pcount is not None:
        system.total_processes = pcount
    os_info = blocks.get("os_info", "").strip()
    if os_info:
        system.os_info = os_info
        # Kernel version = build number cho Windows
        m = re.search(r"build\s+(\d+)", os_info)
        if m:
            system.kernel_version = f"Windows Build {m.group(1)}"
    failed = [s.strip() for s in blocks.get("failed_services", "").splitlines() if s.strip()]
    if failed:
        system.failed_systemd_services = failed
    errors = [s.strip() for s in blocks.get("recent_event_errors", "").splitlines() if s.strip()]
    if errors:
        system.last_syslog_errors = errors

    return CurrentMetrics(cpu=cpu, ram=ram, disk=disk, network=network, system=system), warnings


__all__ = ["WINDOWS_HEALTH_SCRIPT", "parse_windows_metrics"]
