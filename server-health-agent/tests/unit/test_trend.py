from datetime import datetime, timedelta

from server_agent.analyzer.thresholds import Thresholds
from server_agent.analyzer.trend import TrendAnalyzer
from server_agent.models.input import HistoricalMetrics


def _series_ascending(start: float, slope_per_day: float, days: int = 10) -> list[tuple[datetime, float]]:
    base = datetime(2025, 5, 10)
    return [(base + timedelta(days=i), start + slope_per_day * i) for i in range(days)]


def test_no_history_returns_none():
    assert TrendAnalyzer(Thresholds()).analyze(None) is None


def test_ram_uptrend_flags_leak_anomaly():
    history = HistoricalMetrics(ram_usage=_series_ascending(71, 2.5))  # +2.5%/day
    t = TrendAnalyzer(Thresholds()).analyze(history)
    assert t is not None
    assert any("memory leak" in a.lower() for a in t.anomalies)
    ram_trend = next(x for x in t.trends if x.metric_name == "ram_used_percent")
    assert ram_trend.direction == "UP"
    assert ram_trend.days_until_critical is not None  # projection có giá trị


def test_disk_uptrend_projection():
    history = HistoricalMetrics(disk_usage={"/data": _series_ascending(70, 1.8)})
    t = TrendAnalyzer(Thresholds()).analyze(history)
    assert t is not None
    disk_trend = next(x for x in t.trends if "/data" in x.metric_name)
    assert disk_trend.direction == "UP"
    assert disk_trend.days_until_critical is not None
    assert disk_trend.days_until_critical > 0


def test_flat_trend():
    history = HistoricalMetrics(cpu_usage=_series_ascending(50, 0))
    t = TrendAnalyzer(Thresholds()).analyze(history)
    assert t is not None
    cpu_trend = next(x for x in t.trends if x.metric_name == "cpu_usage_percent")
    assert cpu_trend.direction == "FLAT"
