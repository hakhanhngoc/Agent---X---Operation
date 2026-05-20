import os

from server_agent.analyzer.thresholds import Thresholds, load_thresholds_from_env


def test_defaults():
    t = Thresholds()
    assert t.cpu_warning == 80.0
    assert t.cpu_critical == 90.0
    assert t.ram_critical == 95.0


def test_env_override(monkeypatch):
    monkeypatch.setenv("CPU_WARNING_THRESHOLD", "75")
    monkeypatch.setenv("RAM_CRITICAL_THRESHOLD", "99")
    t = load_thresholds_from_env()
    assert t.cpu_warning == 75.0
    assert t.ram_critical == 99.0
    # Cái không override giữ default
    assert t.cpu_critical == 90.0


def test_env_invalid_falls_back_to_default(monkeypatch):
    monkeypatch.setenv("CPU_WARNING_THRESHOLD", "not-a-number")
    t = load_thresholds_from_env()
    assert t.cpu_warning == 80.0
