"""Phân tích trend 10 ngày — linear regression slope + spike detection."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

import numpy as np

from ..models.input import HistoricalMetrics
from ..models.output import MetricTrend, TrendAnalysis
from .thresholds import Thresholds


def _slope_per_day(points: list[tuple[datetime, float]]) -> float | None:
    """Linear regression slope (đơn vị metric / ngày). None nếu < 3 điểm."""
    if not points or len(points) < 3:
        return None
    t0 = points[0][0]
    xs = np.array([(p[0] - t0).total_seconds() / 86400.0 for p in points], dtype=float)
    ys = np.array([p[1] for p in points], dtype=float)
    if xs.std() < 1e-9:
        return None
    slope, _intercept = np.polyfit(xs, ys, 1)
    return float(slope)


def _direction(slope: float | None, threshold: float = 0.5) -> Literal["UP", "DOWN", "FLAT"]:
    if slope is None:
        return "FLAT"
    if slope > threshold:
        return "UP"
    if slope < -threshold:
        return "DOWN"
    return "FLAT"


def _count_spikes(points: list[tuple[datetime, float]], threshold_warn: float) -> int:
    return sum(1 for _, v in points if v >= threshold_warn)


def _project_days(current: float, slope_per_day: float, critical: float) -> int | None:
    if slope_per_day <= 0 or current >= critical:
        return None
    return int((critical - current) / slope_per_day)


class TrendAnalyzer:
    def __init__(self, thresholds: Thresholds) -> None:
        self.t = thresholds

    def analyze(self, history: HistoricalMetrics | None) -> TrendAnalysis | None:
        if history is None:
            return None
        trends: list[MetricTrend] = []
        anomalies: list[str] = []

        if history.cpu_usage:
            t = self._trend("cpu_usage_percent", history.cpu_usage, self.t.cpu_warning, self.t.cpu_critical)
            trends.append(t)
        if history.ram_usage:
            t = self._trend("ram_used_percent", history.ram_usage, self.t.ram_warning, self.t.ram_critical)
            if t.direction == "UP" and t.slope_per_day and t.slope_per_day > 1.0:
                anomalies.append(
                    f"RAM tăng nhanh {t.slope_per_day:.1f}%/ngày — nghi memory leak"
                )
            trends.append(t)
        if history.disk_usage:
            for mount, pts in history.disk_usage.items():
                t = self._trend(
                    f"disk_used_percent[{mount}]",
                    pts,
                    self.t.disk_warning,
                    self.t.disk_critical,
                )
                trends.append(t)
        if history.disk_iops:
            t = self._trend("disk_iops", history.disk_iops, 0, 0)
            trends.append(t)

        return TrendAnalysis(trends=trends, anomalies=anomalies)

    def _trend(
        self,
        name: str,
        points: list[tuple[datetime, float]],
        warn: float,
        critical: float,
    ) -> MetricTrend:
        slope = _slope_per_day(points)
        direction = _direction(slope)
        spikes = _count_spikes(points, warn) if warn > 0 else 0
        current = points[-1][1] if points else 0.0
        days_left = (
            _project_days(current, slope, critical) if slope is not None and critical > 0 else None
        )

        if direction == "UP":
            summary = f"Tăng {slope:.2f}/ngày (từ {points[0][1]:.1f} → {current:.1f})"
            if days_left is not None:
                summary += f" — dự kiến đạt {critical:.0f} sau {days_left} ngày"
        elif direction == "DOWN":
            summary = f"Giảm {abs(slope or 0):.2f}/ngày (từ {points[0][1]:.1f} → {current:.1f})"
        else:
            summary = f"Ổn định avg {np.mean([p[1] for p in points]):.1f}"
        if spikes > 0:
            summary += f", có {spikes} ngày vượt ngưỡng warning"

        return MetricTrend(
            metric_name=name,
            direction=direction,
            slope_per_day=round(slope, 4) if slope is not None else None,
            spike_count=spikes,
            summary=summary,
            days_until_critical=days_left,
        )
