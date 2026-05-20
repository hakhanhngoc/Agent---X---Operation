"""Tất cả lệnh Linux cần thu thập, nhóm theo category.

Mỗi command có metadata: name, cmd, timeout, parser. Collector sẽ chạy tất cả
song song qua 1 SSH connection (asyncssh multiplex), parser ánh xạ bằng tên hàm
trong `parser.py`.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Command:
    name: str
    cmd: str
    timeout: float = 15.0
    parser: str = ""  # tên hàm trong parser.py


# ---------- CPU ----------
CPU_COMMANDS: dict[str, Command] = {
    "load_avg": Command("load_avg", "cat /proc/loadavg", parser="parse_load_avg"),
    "nproc": Command("nproc", "nproc", parser="parse_nproc"),
    "cpu_stat": Command(
        "cpu_stat",
        "cat /proc/stat | head -1 && sleep 1 && cat /proc/stat | head -1",
        timeout=5,
        parser="parse_cpu_stat_delta",
    ),
    "iostat_cpu": Command(
        "iostat_cpu",
        "iostat -c 1 2 2>/dev/null | tail -2 || true",
        timeout=8,
        parser="parse_iostat_cpu",
    ),
    "top_cpu_procs": Command(
        "top_cpu_procs",
        "ps -eo pid,user,pcpu,pmem,comm --sort=-pcpu --no-headers | head -5",
        parser="parse_ps_top",
    ),
}

# ---------- RAM ----------
RAM_COMMANDS: dict[str, Command] = {
    "free_mem": Command("free_mem", "free -m", parser="parse_free"),
    "oom_count": Command(
        "oom_count",
        "(dmesg 2>/dev/null || journalctl -k --no-pager 2>/dev/null) | grep -ic 'out of memory' || true",
        parser="parse_oom_count",
    ),
    "top_ram_procs": Command(
        "top_ram_procs",
        "ps -eo pid,user,pcpu,pmem,comm --sort=-pmem --no-headers | head -5",
        parser="parse_ps_top",
    ),
}

# ---------- DISK ----------
DISK_COMMANDS: dict[str, Command] = {
    "df_size": Command("df_size", "df -PT 2>/dev/null | tail -n +2", parser="parse_df_size"),
    "df_inode": Command("df_inode", "df -Pi 2>/dev/null | tail -n +2", parser="parse_df_inode"),
    "iostat_disk": Command(
        "iostat_disk",
        "iostat -dx 1 3 2>/dev/null | tail -n +4 || true",
        timeout=10,
        parser="parse_iostat_disk",
    ),
}

# ---------- NETWORK ----------
NETWORK_COMMANDS: dict[str, Command] = {
    "net_dev_1": Command("net_dev_1", "cat /proc/net/dev", parser="parse_proc_net_dev"),
    "net_dev_2": Command(
        "net_dev_2",
        "sleep 1 && cat /proc/net/dev",
        timeout=5,
        parser="parse_proc_net_dev",
    ),
    "ss_summary": Command(
        "ss_summary",
        "ss -s 2>/dev/null || netstat -an | awk '/^tcp/{print $6}' | sort | uniq -c",
        parser="parse_ss_summary",
    ),
    "tcp_states": Command(
        "tcp_states",
        "ss -tan 2>/dev/null | awk 'NR>1{print $1}' | sort | uniq -c",
        parser="parse_tcp_states",
    ),
}

# ---------- SYSTEM ----------
SYSTEM_COMMANDS: dict[str, Command] = {
    "uptime": Command("uptime", "cat /proc/uptime", parser="parse_uptime"),
    "who_reboot": Command("who_reboot", "who -b 2>/dev/null || true", parser="parse_who_b"),
    "ps_stat": Command(
        "ps_stat",
        "ps axo stat= | tr -d ' '",
        parser="parse_ps_stat",
    ),
    "fd_count": Command(
        "fd_count",
        "cat /proc/sys/fs/file-nr 2>/dev/null || echo '0 0 0'",
        parser="parse_fd_count",
    ),
    "ulimit_n": Command("ulimit_n", "ulimit -n 2>/dev/null || echo unlimited", parser="parse_ulimit"),
    "systemd_failed": Command(
        "systemd_failed",
        "systemctl --failed --no-pager --no-legend 2>/dev/null || true",
        parser="parse_systemd_failed",
    ),
    "clock_offset": Command(
        "clock_offset",
        "chronyc tracking 2>/dev/null || ntpq -p 2>/dev/null || true",
        parser="parse_clock_offset",
    ),
    "kernel": Command("kernel", "uname -r", parser="parse_str"),
    "os_release": Command(
        "os_release",
        "cat /etc/os-release 2>/dev/null | head -5 || true",
        parser="parse_str",
    ),
    "syslog_errors": Command(
        "syslog_errors",
        "journalctl -n 10 --no-pager -p err 2>/dev/null || tail -20 /var/log/syslog 2>/dev/null || true",
        timeout=10,
        parser="parse_syslog_lines",
    ),
}


ALL_COMMANDS: dict[str, Command] = {
    **CPU_COMMANDS,
    **RAM_COMMANDS,
    **DISK_COMMANDS,
    **NETWORK_COMMANDS,
    **SYSTEM_COMMANDS,
}
