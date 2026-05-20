from server_agent.collector.parser import (
    parse_cpu_stat_delta,
    parse_df_inode,
    parse_df_size,
    parse_free,
    parse_load_avg,
    parse_oom_count,
    parse_proc_net_dev,
    parse_ps_top,
    parse_systemd_failed,
    parse_tcp_states,
    parse_uptime,
)
from tests.fixtures.mock_ssh_outputs import CRITICAL_SERVER, HEALTHY_SERVER


def test_parse_load_avg():
    r = parse_load_avg(HEALTHY_SERVER["load_avg"])
    assert r["load_1m"] == 0.45
    assert r["load_5m"] == 0.52
    assert r["load_15m"] == 0.61


def test_parse_load_avg_invalid():
    assert parse_load_avg("") == {}
    assert parse_load_avg("incomplete data") == {}


def test_parse_cpu_stat_delta_healthy():
    r = parse_cpu_stat_delta(HEALTHY_SERVER["cpu_stat"])
    assert "cpu_usage_percent" in r
    assert 0 < r["cpu_usage_percent"] < 30  # healthy server, low usage


def test_parse_cpu_stat_delta_critical():
    r = parse_cpu_stat_delta(CRITICAL_SERVER["cpu_stat"])
    # Critical sample: delta idle = 50, iowait = 400, total dominated by busy
    assert r["cpu_usage_percent"] > 50


def test_parse_free():
    r = parse_free(HEALTHY_SERVER["free_mem"])
    assert r["ram_total_mb"] == 16000
    assert r["ram_used_mb"] == 4000
    assert r["ram_used_percent"] == 25.0
    assert r["swap_used_percent"] == 0.0


def test_parse_free_critical():
    r = parse_free(CRITICAL_SERVER["free_mem"])
    assert r["ram_total_mb"] == 16000
    assert r["ram_used_percent"] == 95.0
    assert r["swap_used_percent"] > 60


def test_parse_oom_count():
    assert parse_oom_count("0") == 0
    assert parse_oom_count("5") == 5
    assert parse_oom_count("") == 0


def test_parse_df_size():
    r = parse_df_size(HEALTHY_SERVER["df_size"])
    assert len(r) == 2
    assert r[0]["mount_point"] == "/"
    assert r[0]["used_percent"] == 40.0


def test_parse_df_size_critical():
    r = parse_df_size(CRITICAL_SERVER["df_size"])
    assert r[0]["used_percent"] == 95.0


def test_parse_df_inode():
    r = parse_df_inode(HEALTHY_SERVER["df_inode"])
    assert r["/"] == 4.0
    assert r["/data"] == 2.0


def test_parse_ps_top():
    r = parse_ps_top(HEALTHY_SERVER["top_cpu_procs"])
    assert len(r) == 3
    assert r[0]["pid"] == 1234
    assert r[0]["cpu_percent"] == 5.2
    assert r[0]["command"] == "java -jar app.jar"


def test_parse_proc_net_dev():
    r = parse_proc_net_dev(HEALTHY_SERVER["net_dev_1"])
    assert "eth0" in r
    assert "lo" not in r  # loopback bị filter
    assert r["eth0"]["rx_bytes"] == 1000000


def test_parse_tcp_states():
    r = parse_tcp_states(HEALTHY_SERVER["tcp_states"])
    assert r["ESTAB"] == 30
    assert r["TIME_WAIT"] == 5


def test_parse_systemd_failed_empty():
    assert parse_systemd_failed("") == []


def test_parse_systemd_failed_critical():
    r = parse_systemd_failed(CRITICAL_SERVER["systemd_failed"])
    assert r == ["nginx.service"]


def test_parse_uptime():
    r = parse_uptime("1234567.89 9876543.21")
    assert r == 1234567.89
    assert parse_uptime("") is None
