from server_agent.analyzer.analyzer import Analyzer
from server_agent.analyzer.thresholds import Thresholds
from server_agent.models.metrics import (
    CpuMetrics,
    CurrentMetrics,
    DiskMetrics,
    DiskPartition,
    NetworkMetrics,
    RamMetrics,
    SystemMetrics,
)


def _make_thresholds() -> Thresholds:
    return Thresholds()


def test_healthy_server_no_issues():
    m = CurrentMetrics(
        cpu=CpuMetrics(cpu_usage_percent=10.0, cpu_iowait_percent=1.0, num_cpu_cores=8),
        ram=RamMetrics(ram_used_percent=25.0, swap_used_percent=0.0),
        disk=DiskMetrics(partitions=[DiskPartition(mount_point="/", used_percent=40.0)]),
        network=NetworkMetrics(time_wait_connections=20, close_wait_connections=5),
        system=SystemMetrics(zombie_process_count=0),
    )
    issues = Analyzer(_make_thresholds()).analyze(m)
    assert issues == []


def test_cpu_critical():
    m = CurrentMetrics(cpu=CpuMetrics(cpu_usage_percent=95.0, num_cpu_cores=4))
    issues = Analyzer(_make_thresholds()).analyze(m)
    assert any(i.category == "CPU" and i.severity == "CRITICAL" for i in issues)


def test_ram_critical_with_evidence():
    m = CurrentMetrics(
        ram=RamMetrics(
            ram_used_percent=96.0,
            ram_available_mb=200,
            swap_used_percent=70.0,
        )
    )
    issues = Analyzer(_make_thresholds()).analyze(m)
    ram_issue = next(i for i in issues if i.category == "RAM" and "sử dụng" in i.title)
    assert ram_issue.severity == "CRITICAL"
    assert any("available=200MB" in e for e in ram_issue.evidence)


def test_disk_warning():
    m = CurrentMetrics(
        disk=DiskMetrics(partitions=[DiskPartition(mount_point="/data", used_percent=87.0)])
    )
    issues = Analyzer(_make_thresholds()).analyze(m)
    assert any(i.category == "DISK" and i.severity == "WARNING" for i in issues)


def test_load_avg_relative_to_cores():
    # 4 cores, load 15m = 5.0 → vượt cores (1.0 ratio)
    m = CurrentMetrics(
        cpu=CpuMetrics(num_cpu_cores=4, cpu_load_avg_15m=5.0)
    )
    issues = Analyzer(_make_thresholds()).analyze(m)
    load_issue = next(i for i in issues if "Load" in i.title)
    assert load_issue.severity == "CRITICAL"


def test_close_wait_critical_implies_fd_leak_message():
    m = CurrentMetrics(network=NetworkMetrics(close_wait_connections=600))
    issues = Analyzer(_make_thresholds()).analyze(m)
    cw_issue = next(i for i in issues if "CLOSE_WAIT" in i.title)
    assert cw_issue.severity == "CRITICAL"
    assert "leak" in cw_issue.detail.lower()


def test_oom_critical():
    m = CurrentMetrics(ram=RamMetrics(oom_kill_count=5))
    issues = Analyzer(_make_thresholds()).analyze(m)
    assert any(i.severity == "CRITICAL" and "OOM" in i.title for i in issues)


def test_severity_ordering():
    m = CurrentMetrics(
        cpu=CpuMetrics(cpu_usage_percent=95.0, num_cpu_cores=4),
        ram=RamMetrics(swap_used_percent=60.0, swap_total_mb=4096),
    )
    issues = Analyzer(_make_thresholds()).analyze(m)
    # CRITICAL phải đứng trước WARNING
    severities = [i.severity for i in issues]
    assert severities.index("CRITICAL") < severities.index("WARNING")
