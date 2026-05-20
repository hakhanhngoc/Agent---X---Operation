"""Ví dụ truyền HistoricalMetrics — agent sẽ phân tích trend 10 ngày."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta

from server_agent import ServerAgent
from server_agent.models import ServerInput
from server_agent.models.input import HistoricalMetrics


def _series_uptrend(start: float, slope_per_day: float, days: int = 10):
    base = datetime.utcnow() - timedelta(days=days)
    return [(base + timedelta(days=i), start + slope_per_day * i) for i in range(days)]


async def main() -> None:
    server = ServerInput(
        ip="10.1.1.100",
        username="monitor",
        ssh_key_path="/home/user/.ssh/id_rsa",
        hostname="app-server-01",
        historical_metrics=HistoricalMetrics(
            ram_usage=_series_uptrend(71, 2.3),   # 71% → 94% (memory leak pattern)
            cpu_usage=_series_uptrend(50, 0.2),
            disk_usage={"/data": _series_uptrend(70, 1.8)},
        ),
    )
    report = await ServerAgent().check(server)
    print(report.model_dump_json(indent=2))


if __name__ == "__main__":
    asyncio.run(main())
