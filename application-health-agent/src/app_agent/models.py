"""Pydantic models cho input/output."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field

OverallStatus = Literal["HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"]
Severity = Literal["INFO", "WARNING", "CRITICAL"]


class HealthCheckProfile(str, Enum):
    GENERIC_HTTP = "GENERIC_HTTP"
    SPRING_BOOT_ACTUATOR = "SPRING_BOOT_ACTUATOR"
    NODE_HEALTH_JSON = "NODE_HEALTH_JSON"
    NGINX_STATUS = "NGINX_STATUS"
    WEB_PAGE_ASSERT = "WEB_PAGE_ASSERT"
    REST_API_MULTI = "REST_API_MULTI"
    TOMCAT_MANAGER = "TOMCAT_MANAGER"
    PROMETHEUS_METRICS = "PROMETHEUS_METRICS"
    REDIS_PING = "REDIS_PING"
    POSTGRES_PING = "POSTGRES_PING"
    MYSQL_PING = "MYSQL_PING"
    SMTP_BANNER = "SMTP_BANNER"
    MINIO_HEALTH = "MINIO_HEALTH"
    CADDY_ADMIN = "CADDY_ADMIN"
    TURN_STUN_BIND = "TURN_STUN_BIND"


class CheckInput(BaseModel):
    """Body POST /check — BE forward từ CMDB."""

    ci_id: int
    ci_code: str
    ci_name: str
    url: str | None = None
    host: str | None = None
    port: int | None = None
    container_name: str | None = None
    timeout_seconds: int = Field(default=10, ge=1, le=60)
    # V17 — profile-based probing. None = GENERIC_HTTP (giữ behavior cũ).
    profile: HealthCheckProfile = HealthCheckProfile.GENERIC_HTTP
    # Profile-specific config + optional "extras" array (vd DNS_RESOLVE).
    config: dict[str, Any] = Field(default_factory=dict)


class HttpProbeResult(BaseModel):
    url: str
    status_code: int | None = None
    response_time_ms: int | None = None
    error: str | None = None


class TcpProbeResult(BaseModel):
    host: str
    port: int
    open: bool
    response_time_ms: int | None = None
    error: str | None = None


class Issue(BaseModel):
    severity: Severity
    category: str
    title: str
    message: str


class ProfileSection(BaseModel):
    """Section render trên FE — mỗi profile có thể trả nhiều section.

    `ok`: pass/fail; `details`: dict free-form FE render (key/value list)."""

    key: str  # vd "actuator.health" — ổn định, dùng làm React key
    label: str
    ok: bool
    summary: str = ""
    details: dict[str, Any] = Field(default_factory=dict)


class HealthReport(BaseModel):
    id: str
    ci_id: int
    ci_code: str
    ci_name: str
    profile: str  # HealthCheckProfile value
    checked_at: datetime
    duration_ms: int
    overall_status: OverallStatus
    health_score: int = Field(ge=0, le=100)
    http_probe: HttpProbeResult | None = None
    tcp_probe: TcpProbeResult | None = None
    issues: list[Issue] = Field(default_factory=list)
    # V17 — profile-specific sections (vd actuator components, parsed nginx stats…)
    sections: list[ProfileSection] = Field(default_factory=list)


class HistoryItem(BaseModel):
    """Tóm tắt dùng cho list /history."""

    id: str
    ci_id: int
    ci_code: str
    ci_name: str
    profile: str
    overall_status: OverallStatus
    health_score: int
    checked_at: datetime
    duration_ms: int
    issue_count: int


class ServiceHealth(BaseModel):
    status: Literal["ok"] = "ok"
    history_count: int


class CheckResponse(BaseModel):
    history_id: str
    report: HealthReport
