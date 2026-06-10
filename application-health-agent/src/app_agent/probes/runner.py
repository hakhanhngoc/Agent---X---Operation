"""Orchestrator — dispatch profile + chạy extras → HealthReport."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

from ..models import HealthCheckProfile, HealthReport, OverallStatus
from . import (
    caddy_admin,
    dns_resolve,
    docker_container_state,
    generic_http,
    minio_health,
    mysql_ping,
    nginx_status,
    node_health,
    postgres_ping,
    prometheus_metrics,
    redis_ping,
    rest_api_multi,
    smtp_banner,
    spring_actuator,
    tls_cert_expiry,
    tomcat_manager,
    turn_stun_bind,
    web_page_assert,
)
from .common import ProbeOutput

PROFILE_HANDLERS = {
    HealthCheckProfile.GENERIC_HTTP: generic_http.run,
    HealthCheckProfile.SPRING_BOOT_ACTUATOR: spring_actuator.run,
    HealthCheckProfile.NODE_HEALTH_JSON: node_health.run,
    HealthCheckProfile.NGINX_STATUS: nginx_status.run,
    HealthCheckProfile.WEB_PAGE_ASSERT: web_page_assert.run,
    HealthCheckProfile.REST_API_MULTI: rest_api_multi.run,
    HealthCheckProfile.TOMCAT_MANAGER: tomcat_manager.run,
    HealthCheckProfile.PROMETHEUS_METRICS: prometheus_metrics.run,
    HealthCheckProfile.REDIS_PING: redis_ping.run,
    HealthCheckProfile.POSTGRES_PING: postgres_ping.run,
    HealthCheckProfile.MYSQL_PING: mysql_ping.run,
    HealthCheckProfile.SMTP_BANNER: smtp_banner.run,
    HealthCheckProfile.MINIO_HEALTH: minio_health.run,
    HealthCheckProfile.CADDY_ADMIN: caddy_admin.run,
    HealthCheckProfile.TURN_STUN_BIND: turn_stun_bind.run,
}

EXTRA_HANDLERS = {
    "DNS_RESOLVE": dns_resolve.run,
    "TLS_CERT_EXPIRY": tls_cert_expiry.run,
    "DOCKER_CONTAINER_STATE": docker_container_state.run,
}


async def run_check(ctx, history_id: str, started_at: float) -> HealthReport:
    """Chạy main profile + iterate extras → merge issues + score → HealthReport."""

    handler = PROFILE_HANDLERS.get(ctx.profile, generic_http.run)
    main_out: ProbeOutput = await handler(ctx)

    # Extras (config.extras = [{type: "DNS_RESOLVE", ...}, ...])
    extras_raw = (ctx.config or {}).get("extras") or []
    extras_outputs: list[ProbeOutput] = []
    for item in extras_raw:
        if not isinstance(item, dict):
            continue
        extra_type = item.get("type")
        extra_handler = EXTRA_HANDLERS.get(extra_type)
        if not extra_handler:
            continue
        try:
            extras_outputs.append(await extra_handler(ctx, item))
        except Exception as e:  # noqa: BLE001
            # extras không nên crash main probe
            from ..models import Issue, ProfileSection
            err_out = ProbeOutput()
            err_out.score_delta = -10
            err_out.issues.append(
                Issue(severity="WARNING", category="EXTRA",
                      title=f"Extra {extra_type} crashed", message=str(e))
            )
            err_out.sections.append(
                ProfileSection(key=f"extra.{extra_type.lower()}",
                               label=f"Extra: {extra_type}",
                               ok=False, summary=str(e), details={})
            )
            extras_outputs.append(err_out)

    # Merge
    issues = list(main_out.issues)
    sections = list(main_out.sections)
    score = 100 + main_out.score_delta
    forced = main_out.forced_status

    for ex in extras_outputs:
        issues.extend(ex.issues)
        sections.extend(ex.sections)
        score += ex.score_delta
        # Extras không override forced status

    score = max(0, min(100, score))

    # Determine overall_status
    overall = _grade_overall(score, issues, forced)

    duration_ms = int((time.perf_counter() - started_at) * 1000)
    return HealthReport(
        id=history_id,
        ci_id=ctx.ci_id,
        ci_code=ctx.ci_code,
        ci_name=ctx.ci_name,
        profile=ctx.profile.value if hasattr(ctx.profile, "value") else str(ctx.profile),
        checked_at=datetime.now(timezone.utc),
        duration_ms=duration_ms,
        overall_status=overall,
        health_score=score,
        http_probe=main_out.http_probe,
        tcp_probe=main_out.tcp_probe,
        issues=issues,
        sections=sections,
    )


def _grade_overall(score: int, issues: list, forced: str | None) -> OverallStatus:
    if forced in ("HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"):
        return forced  # type: ignore[return-value]
    # Severity-priority: any CRITICAL issue → CRITICAL; else any WARNING → WARNING; else HEALTHY
    sev = {i.severity for i in issues}
    if "CRITICAL" in sev or score <= 30:
        return "CRITICAL"
    if "WARNING" in sev or score <= 70:
        return "WARNING"
    return "HEALTHY"
