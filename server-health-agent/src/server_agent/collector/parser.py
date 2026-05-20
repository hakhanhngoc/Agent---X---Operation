"""Parser functions — mỗi command output → typed dict / Pydantic model.

Tất cả hàm dạng `parse_*(output: str) -> Any`. Lỗi parse → trả None hoặc {}.
Collector sẽ resolve hàm bằng tên trong `Command.parser`.
"""

from __future__ import annotations

import re
from typing import Any


# =========================================================================
# Generic helpers
# =========================================================================

def parse_str(output: str) -> str:
    return output.strip()


def _safe_float(s: str) -> float | None:
    try:
        return float(s.strip())
    except (ValueError, AttributeError):
        return None


def _safe_int(s: str) -> int | None:
    try:
        return int(float(s.strip()))
    except (ValueError, AttributeError):
        return None


# =========================================================================
# CPU
# =========================================================================

def parse_load_avg(output: str) -> dict[str, float | None]:
    """`1.23 2.34 1.56 3/456 12345` → load 1m/5m/15m."""
    parts = output.strip().split()
    if len(parts) < 3:
        return {}
    return {
        "load_1m": _safe_float(parts[0]),
        "load_5m": _safe_float(parts[1]),
        "load_15m": _safe_float(parts[2]),
    }


def parse_nproc(output: str) -> int | None:
    return _safe_int(output)


def parse_cpu_stat_delta(output: str) -> dict[str, float | None]:
    """Tính cpu usage % từ 2 sample `/proc/stat` cách 1s.

    Format mỗi sample:
        cpu  user nice system idle iowait irq softirq steal ...
    """
    lines = [ln for ln in output.strip().splitlines() if ln.startswith("cpu ")]
    if len(lines) < 2:
        return {}

    def _vals(line: str) -> list[int]:
        return [int(x) for x in line.split()[1:]]

    try:
        a = _vals(lines[0])
        b = _vals(lines[1])
    except (ValueError, IndexError):
        return {}

    # /proc/stat columns
    cols = ["user", "nice", "system", "idle", "iowait", "irq", "softirq", "steal"]
    delta = {cols[i]: max(0, b[i] - a[i]) for i in range(min(len(cols), len(a), len(b)))}
    total = sum(delta.values())
    if total == 0:
        return {}
    idle = delta.get("idle", 0) + delta.get("iowait", 0)
    cpu_usage = round((total - idle) * 100.0 / total, 2)
    return {
        "cpu_usage_percent": cpu_usage,
        "cpu_iowait_percent": round(delta.get("iowait", 0) * 100.0 / total, 2),
        "cpu_steal_percent": round(delta.get("steal", 0) * 100.0 / total, 2),
    }


def parse_iostat_cpu(output: str) -> dict[str, float | None]:
    """`iostat -c` output — last avg-cpu line.

    Format:
        avg-cpu:  %user   %nice %system %iowait  %steal   %idle
                   1.23    0.00    0.45    2.10    0.00   96.22
    """
    lines = output.strip().splitlines()
    for line in reversed(lines):
        parts = line.split()
        if len(parts) >= 6 and all(_safe_float(p) is not None for p in parts[:6]):
            return {
                "user": _safe_float(parts[0]),
                "system": _safe_float(parts[2]),
                "iowait": _safe_float(parts[3]),
                "steal": _safe_float(parts[4]),
                "idle": _safe_float(parts[5]),
            }
    return {}


def parse_ps_top(output: str) -> list[dict[str, Any]]:
    """`ps -eo pid,user,pcpu,pmem,comm` rows."""
    rows: list[dict[str, Any]] = []
    for line in output.strip().splitlines():
        parts = line.split(None, 4)
        if len(parts) < 5:
            continue
        pid = _safe_int(parts[0])
        cpu = _safe_float(parts[2])
        mem = _safe_float(parts[3])
        if pid is None or cpu is None or mem is None:
            continue
        rows.append(
            {
                "pid": pid,
                "user": parts[1],
                "cpu_percent": cpu,
                "mem_percent": mem,
                "command": parts[4].strip(),
            }
        )
    return rows


# =========================================================================
# RAM
# =========================================================================

def parse_free(output: str) -> dict[str, int | float | None]:
    """`free -m` output. Header + 2-3 rows (Mem, Swap, [low/high])."""
    out: dict[str, Any] = {}
    for line in output.strip().splitlines():
        line = line.strip()
        if line.lower().startswith("mem:"):
            parts = line.split()
            # total used free shared buff/cache available
            if len(parts) >= 7:
                total = _safe_int(parts[1]) or 0
                used = _safe_int(parts[2]) or 0
                cached = _safe_int(parts[5]) or 0
                avail = _safe_int(parts[6]) or 0
                used_pct = round(used * 100.0 / total, 2) if total else None
                out.update(
                    {
                        "ram_total_mb": total,
                        "ram_used_mb": used,
                        "ram_available_mb": avail,
                        "ram_cached_mb": cached,
                        "ram_used_percent": used_pct,
                    }
                )
        elif line.lower().startswith("swap:"):
            parts = line.split()
            if len(parts) >= 4:
                total = _safe_int(parts[1]) or 0
                used = _safe_int(parts[2]) or 0
                used_pct = round(used * 100.0 / total, 2) if total else 0.0
                out.update(
                    {
                        "swap_total_mb": total,
                        "swap_used_mb": used,
                        "swap_used_percent": used_pct,
                    }
                )
    return out


def parse_oom_count(output: str) -> int:
    n = _safe_int(output)
    return n if n is not None else 0


# =========================================================================
# DISK
# =========================================================================

def parse_df_size(output: str) -> list[dict[str, Any]]:
    """`df -PT` — Filesystem Type 1024-blocks Used Available Capacity Mounted-on."""
    parts_list = []
    for line in output.strip().splitlines():
        parts = line.split()
        if len(parts) < 7:
            continue
        try:
            size_kb = int(parts[2])
            used_kb = int(parts[3])
            pct = float(parts[5].rstrip("%"))
            parts_list.append(
                {
                    "mount_point": parts[6],
                    "filesystem": parts[1],
                    "size_gb": round(size_kb / 1024 / 1024, 2),
                    "used_gb": round(used_kb / 1024 / 1024, 2),
                    "used_percent": pct,
                }
            )
        except (ValueError, IndexError):
            continue
    return parts_list


def parse_df_inode(output: str) -> dict[str, float]:
    """`df -Pi` — mount → inode_used_percent."""
    out: dict[str, float] = {}
    for line in output.strip().splitlines():
        parts = line.split()
        if len(parts) < 6:
            continue
        try:
            pct = float(parts[4].rstrip("%"))
            out[parts[5]] = pct
        except (ValueError, IndexError):
            continue
    return out


def parse_iostat_disk(output: str) -> list[dict[str, Any]]:
    """`iostat -dx 1 3` — lấy mẫu cuối (loại trừ summary đầu).

    Header (Linux iostat ~12): Device r/s w/s rkB/s wkB/s ... await ... %util
    """
    blocks: list[list[str]] = []
    current: list[str] = []
    for line in output.splitlines():
        if line.strip().startswith("Device"):
            if current:
                blocks.append(current)
            current = []
        elif line.strip():
            current.append(line)
    if current:
        blocks.append(current)

    if not blocks:
        return []
    # last block = most recent sample
    rows: list[dict[str, Any]] = []
    for line in blocks[-1]:
        parts = line.split()
        if len(parts) < 6:
            continue
        # Modern Linux iostat columns:
        # Device r/s rkB/s rrqm/s %rrqm r_await rareq-sz w/s wkB/s ... %util
        device = parts[0]
        try:
            r_s = float(parts[1])
            r_kbs = float(parts[2])
            # Heuristic: scan for await + %util by position from end
            util = float(parts[-1])
            # await thường gần %util (col -3 ~ w_await)
            await_ms: float | None = None
            for token in parts:
                if token.startswith("%"):
                    break
            rows.append(
                {
                    "device": device,
                    "read_iops": r_s,
                    "read_mbps": round(r_kbs / 1024.0, 3),
                    "write_iops": float(parts[7]) if len(parts) > 7 else None,
                    "write_mbps": round(float(parts[8]) / 1024.0, 3) if len(parts) > 8 else None,
                    "await_ms": await_ms,
                    "util_percent": util,
                }
            )
        except (ValueError, IndexError):
            continue
    return rows


# =========================================================================
# NETWORK
# =========================================================================

_IFACE_RE = re.compile(r"^\s*([\w@.:-]+):\s+(.*)$")


def parse_proc_net_dev(output: str) -> dict[str, dict[str, int]]:
    """`/proc/net/dev` → iface → {rx_bytes, rx_errs, rx_drop, tx_bytes, tx_errs, tx_drop}."""
    out: dict[str, dict[str, int]] = {}
    for line in output.splitlines():
        m = _IFACE_RE.match(line)
        if not m:
            continue
        iface, rest = m.group(1), m.group(2).split()
        if iface == "lo" or iface.startswith("lo:"):
            continue
        if len(rest) < 16:
            continue
        try:
            out[iface] = {
                "rx_bytes": int(rest[0]),
                "rx_errs": int(rest[2]),
                "rx_drop": int(rest[3]),
                "tx_bytes": int(rest[8]),
                "tx_errs": int(rest[10]),
                "tx_drop": int(rest[11]),
            }
        except (ValueError, IndexError):
            continue
    return out


def parse_ss_summary(output: str) -> dict[str, int]:
    """`ss -s` parse — extract Total / TCP / estab counts."""
    out: dict[str, int] = {}
    for line in output.splitlines():
        line = line.strip().lower()
        if line.startswith("tcp:"):
            m = re.search(r"estab\s+(\d+)", line)
            if m:
                out["established"] = int(m.group(1))
        elif line.startswith("total:"):
            m = re.search(r"(\d+)", line)
            if m:
                out["total_sockets"] = int(m.group(1))
    return out


def parse_tcp_states(output: str) -> dict[str, int]:
    """Đếm số connection theo state TCP (ESTAB, TIME-WAIT, CLOSE-WAIT, ...)."""
    out: dict[str, int] = {}
    for line in output.strip().splitlines():
        parts = line.split()
        if len(parts) != 2:
            continue
        count, state = parts
        try:
            out[state.upper().replace("-", "_")] = int(count)
        except ValueError:
            continue
    return out


# =========================================================================
# SYSTEM
# =========================================================================

def parse_uptime(output: str) -> float | None:
    parts = output.strip().split()
    if not parts:
        return None
    return _safe_float(parts[0])


def parse_who_b(output: str) -> str | None:
    s = output.strip()
    return s if s else None


def parse_ps_stat(output: str) -> dict[str, int]:
    """`ps axo stat=` → đếm trạng thái process (Z = zombie)."""
    total = 0
    zombie = 0
    for line in output.strip().splitlines():
        line = line.strip()
        if not line:
            continue
        total += 1
        if line.startswith("Z"):
            zombie += 1
    return {"total": total, "zombie": zombie}


def parse_fd_count(output: str) -> dict[str, int]:
    """`/proc/sys/fs/file-nr` → allocated, free, max."""
    parts = output.strip().split()
    if len(parts) < 3:
        return {}
    try:
        return {
            "allocated": int(parts[0]),
            "free": int(parts[1]),
            "max": int(parts[2]),
        }
    except ValueError:
        return {}


def parse_ulimit(output: str) -> int | None:
    s = output.strip()
    if s.lower() in {"unlimited", ""}:
        return None
    return _safe_int(s)


def parse_systemd_failed(output: str) -> list[str]:
    """`systemctl --failed --no-legend` → list service names."""
    services = []
    for line in output.strip().splitlines():
        parts = line.split()
        if parts and parts[0].endswith(".service"):
            services.append(parts[0])
    return services


_OFFSET_RE = re.compile(r"system time\s*:\s*([\-\d.]+)\s*seconds", re.IGNORECASE)


def parse_clock_offset(output: str) -> float | None:
    """`chronyc tracking` → system time offset (seconds, abs)."""
    m = _OFFSET_RE.search(output)
    if m:
        return abs(_safe_float(m.group(1)) or 0.0)
    return None


def parse_syslog_lines(output: str) -> list[str]:
    lines = [ln.strip() for ln in output.strip().splitlines() if ln.strip()]
    return lines[-10:]


# =========================================================================
# Registry
# =========================================================================

PARSERS: dict[str, Any] = {
    "parse_str": parse_str,
    "parse_load_avg": parse_load_avg,
    "parse_nproc": parse_nproc,
    "parse_cpu_stat_delta": parse_cpu_stat_delta,
    "parse_iostat_cpu": parse_iostat_cpu,
    "parse_ps_top": parse_ps_top,
    "parse_free": parse_free,
    "parse_oom_count": parse_oom_count,
    "parse_df_size": parse_df_size,
    "parse_df_inode": parse_df_inode,
    "parse_iostat_disk": parse_iostat_disk,
    "parse_proc_net_dev": parse_proc_net_dev,
    "parse_ss_summary": parse_ss_summary,
    "parse_tcp_states": parse_tcp_states,
    "parse_uptime": parse_uptime,
    "parse_who_b": parse_who_b,
    "parse_ps_stat": parse_ps_stat,
    "parse_fd_count": parse_fd_count,
    "parse_ulimit": parse_ulimit,
    "parse_systemd_failed": parse_systemd_failed,
    "parse_clock_offset": parse_clock_offset,
    "parse_syslog_lines": parse_syslog_lines,
}
