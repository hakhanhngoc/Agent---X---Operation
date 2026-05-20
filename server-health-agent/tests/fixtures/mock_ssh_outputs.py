"""Mock SSH outputs cho các scenario — test không cần server thật.

Key = Command.name (xem `collector/commands.py`). Value = stdout giả lập.
"""

from __future__ import annotations


HEALTHY_SERVER: dict[str, str] = {
    "load_avg": "0.45 0.52 0.61 1/234 12345",
    "nproc": "8",
    "cpu_stat": (
        "cpu  100 50 200 8000 30 5 10 0 0 0\n"
        "cpu  120 55 220 8500 35 5 11 0 0 0"
    ),
    "iostat_cpu": (
        "Linux 5.15 (host) 2025-05-20 _x86_64_  (8 CPU)\n\n"
        "avg-cpu:  %user   %nice %system %iowait  %steal   %idle\n"
        "           5.20    0.00    1.50    0.30    0.00   93.00"
    ),
    "top_cpu_procs": (
        "1234 root      5.2  2.1 java -jar app.jar\n"
        "5678 mysql     3.1  4.5 mysqld\n"
        "9999 nginx     1.2  0.5 nginx: master\n"
    ),
    "free_mem": (
        "              total        used        free      shared  buff/cache   available\n"
        "Mem:          16000        4000        8000         200        4000       11500\n"
        "Swap:          4096           0        4096"
    ),
    "oom_count": "0",
    "top_ram_procs": (
        "5678 mysql     3.1  4.5 mysqld\n"
        "1234 root      5.2  2.1 java -jar app.jar\n"
        "1111 redis     0.8  1.2 redis-server\n"
    ),
    "df_size": (
        "/dev/sda1 ext4 50000000 20000000 30000000 40% /\n"
        "/dev/sdb1 xfs  500000000 200000000 300000000 40% /data"
    ),
    "df_inode": (
        "/dev/sda1 3200000 100000 3100000  4% /\n"
        "/dev/sdb1 32000000 500000 31500000  2% /data"
    ),
    "iostat_disk": (
        "Linux 5.15\n\n"
        "Device r/s rkB/s rrqm/s %rrqm r_await rareq-sz w/s wkB/s wrqm/s %wrqm w_await wareq-sz aqu-sz %util\n"
        "sda 5.0 100.0 0.0 0.0 1.5 20.0 10.0 200.0 0.0 0.0 2.0 20.0 0.05 15.0"
    ),
    "net_dev_1": (
        "Inter-|   Receive                                                |  Transmit\n"
        " face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed\n"
        "  eth0:1000000 1000   0    0    0    0    0          0          800000 800   0    0    0    0    0    0\n"
        "    lo:5000   50    0    0    0    0    0          0          5000   50    0    0    0    0    0    0"
    ),
    "net_dev_2": (
        "Inter-|   Receive                                                |  Transmit\n"
        " face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed\n"
        "  eth0:1500000 1500   0    0    0    0    0          0          1200000 1200   0    0    0    0    0    0\n"
        "    lo:5500   55    0    0    0    0    0          0          5500   55    0    0    0    0    0    0"
    ),
    "ss_summary": "Total: 200\nTCP: 50 (estab 30, closed 10, orphaned 0, timewait 5)",
    "tcp_states": "    30 ESTAB\n     5 TIME-WAIT\n     2 LISTEN",
    "uptime": "1234567.89 9876543.21",
    "who_reboot": "         system boot  2025-05-15 09:00",
    "ps_stat": "S\nR\nS\nI\nS",
    "fd_count": "1024 0 1048576",
    "ulimit_n": "65535",
    "systemd_failed": "",
    "clock_offset": "Reference ID    : 8AE.B0.D2.5C\nSystem time     : 0.000123 seconds slow of NTP time",
    "kernel": "5.15.0-91-generic",
    "os_release": 'NAME="Ubuntu"\nVERSION="22.04 LTS"',
    "syslog_errors": "",
}


CRITICAL_SERVER: dict[str, str] = {
    **HEALTHY_SERVER,
    "load_avg": "12.5 11.0 9.8 5/890 99999",  # 8-core: load >> cores
    "cpu_stat": (
        "cpu  500 50 300 200 800 5 10 0 0 0\n"
        "cpu  900 55 320 250 1200 5 11 0 0 0"
    ),
    "free_mem": (
        "              total        used        free      shared  buff/cache   available\n"
        "Mem:          16000       15200         300         200         500         312\n"
        "Swap:          4096        2800        1296"
    ),
    "oom_count": "5",
    "df_size": (
        "/dev/sda1 ext4 50000000 47500000 2500000 95% /\n"
        "/dev/sdb1 xfs  500000000 437500000 62500000 88% /data"
    ),
    "df_inode": (
        "/dev/sda1 3200000 100000 3100000  4% /\n"
        "/dev/sdb1 32000000 500000 31500000  2% /data"
    ),
    "tcp_states": "    30 ESTAB\n  6000 TIME-WAIT\n   700 CLOSE-WAIT\n     2 LISTEN",
    "systemd_failed": "nginx.service                  loaded failed failed nginx web server\n",
    "syslog_errors": (
        "May 20 03:00:00 host kernel: Out of memory: Killed process 1234 (java)\n"
        "May 20 04:15:22 host mysqld: ERROR 1146: Table 'db.t' doesn't exist\n"
    ),
}
