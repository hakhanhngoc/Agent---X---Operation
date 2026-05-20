from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class HistoricalMetrics(BaseModel):
    """Dữ liệu lịch sử 10 ngày — optional, từ Prometheus/Zabbix/Grafana."""

    cpu_usage: list[tuple[datetime, float]] | None = None
    ram_usage: list[tuple[datetime, float]] | None = None
    disk_iops: list[tuple[datetime, float]] | None = None
    disk_usage: dict[str, list[tuple[datetime, float]]] | None = None
    network_in: list[tuple[datetime, float]] | None = None
    network_out: list[tuple[datetime, float]] | None = None


class ServerInput(BaseModel):
    ip: str
    os_type: Literal["linux", "windows"] = "linux"
    username: str
    password: str | None = None
    ssh_key_path: str | None = None
    ssh_port: int = Field(default=22, ge=1, le=65535)
    hostname: str | None = None
    historical_metrics: HistoricalMetrics | None = None

    @model_validator(mode="after")
    def _require_auth(self) -> "ServerInput":
        if not self.password and not self.ssh_key_path:
            raise ValueError("Cần ít nhất một trong password hoặc ssh_key_path")
        return self
