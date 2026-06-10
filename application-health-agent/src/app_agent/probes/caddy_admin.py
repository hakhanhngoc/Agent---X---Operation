"""CADDY_ADMIN — kiểm tra Caddy qua Admin API (mặc định :2019).

Lưu ý: Admin API thường chỉ bind 127.0.0.1 vì lý do bảo mật. Probe sẽ chạy
được nếu agent ở **cùng host** với Caddy, hoặc admin đã expose ra mạng nội bộ.

Config:
  - admin_host (default: ctx.host) — host bind admin API
  - admin_port (default 2019)
  - upstreams_path (default "/reverse_proxy/upstreams")
  - metrics_path (default "/metrics") — Prometheus text
"""

from __future__ import annotations

import re

from .common import ProbeOutput, _conf_int, _conf_str, http_get
from ..models import Issue, ProfileSection


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    cfg = ctx.config or {}
    admin_host = _conf_str(cfg, "admin_host", ctx.host) or ctx.host
    admin_port = _conf_int(cfg, "admin_port", 2019) or 2019
    upstreams_path = _conf_str(cfg, "upstreams_path", "/reverse_proxy/upstreams") or "/reverse_proxy/upstreams"
    metrics_path = _conf_str(cfg, "metrics_path", "/metrics") or "/metrics"
    timeout = float(ctx.timeout_seconds or 10)

    if not admin_host:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No admin_host configured",
                  message="CADDY_ADMIN cần admin_host (mặc định lấy ctx.host).")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    base = f"http://{admin_host}:{admin_port}"

    # 1) /reverse_proxy/upstreams → JSON list
    up_url = f"{base}{upstreams_path}"
    up_http, up_resp = await http_get(up_url, timeout)
    out.http_probe = up_http

    up_ok = up_resp is not None and up_resp.status_code == 200
    if not up_ok:
        out.issues.append(
            Issue(severity="WARNING", category="CADDY",
                  title="Caddy admin upstreams unreachable",
                  message=f"{up_url}: HTTP {up_http.status_code or '—'} {up_http.error or ''}")
        )
        out.score_delta -= 30
        out.sections.append(ProfileSection(
            key="caddy.upstreams", label="Caddy reverse_proxy upstreams",
            ok=False,
            summary=f"HTTP {up_http.status_code or '—'}",
            details={"url": up_url, "error": up_http.error},
        ))
        out.forced_status = "UNREACHABLE" if up_http.error else None
    else:
        try:
            ups = up_resp.json()
        except Exception:  # noqa: BLE001
            ups = []
        if not isinstance(ups, list):
            ups = []
        total = len(ups)
        healthy = 0
        unhealthy_list: list[str] = []
        for u in ups:
            if not isinstance(u, dict):
                continue
            # Caddy trả "address", "num_requests", "fails"
            fails = int(u.get("fails", 0))
            if fails == 0:
                healthy += 1
            else:
                addr = u.get("address", "?")
                unhealthy_list.append(f"{addr} (fails={fails})")
        details_up: dict = {
            "url": up_url,
            "total_upstreams": total,
            "healthy_upstreams": healthy,
        }
        if unhealthy_list:
            details_up["unhealthy"] = unhealthy_list
        ok_up = True
        if total > 0 and healthy < total:
            out.issues.append(
                Issue(severity="WARNING", category="CADDY",
                      title=f"{total - healthy}/{total} upstream(s) failing",
                      message=", ".join(unhealthy_list[:5]))
            )
            out.score_delta -= 20
            ok_up = False
        out.sections.append(ProfileSection(
            key="caddy.upstreams", label="Caddy reverse_proxy upstreams",
            ok=ok_up,
            summary=f"{healthy}/{total} healthy",
            details=details_up,
        ))

    # 2) /metrics → Prometheus text
    pm_url = f"{base}{metrics_path}"
    pm_http, pm_resp = await http_get(pm_url, timeout)
    if pm_resp is not None and pm_resp.status_code == 200:
        text = pm_resp.text
        requests_total = _sum(text, "caddy_http_requests_total")
        errors_total = _sum(text, "caddy_http_request_errors_total")
        in_flight = _sum(text, "caddy_http_requests_in_flight")
        details_pm: dict = {"url": pm_url}
        summary_parts: list[str] = []
        if requests_total is not None:
            details_pm["requests_total"] = int(requests_total)
            summary_parts.append(f"req={int(requests_total)}")
        if errors_total is not None:
            details_pm["errors_total"] = int(errors_total)
            summary_parts.append(f"err={int(errors_total)}")
        if in_flight is not None:
            details_pm["requests_in_flight"] = int(in_flight)
        out.sections.append(ProfileSection(
            key="caddy.metrics", label="Caddy metrics",
            ok=True,
            summary=" · ".join(summary_parts) if summary_parts else "OK",
            details=details_pm,
        ))
    else:
        # Metrics endpoint có thể không bật (config cần `servers { metrics }`) — chỉ warn
        out.sections.append(ProfileSection(
            key="caddy.metrics", label="Caddy metrics",
            ok=False,
            summary=f"HTTP {pm_http.status_code or '—'} (metrics có thể chưa enable)",
            details={"url": pm_url, "error": pm_http.error},
        ))
        out.score_delta -= 5

    return out


_NUM_RE = re.compile(r"\s+([0-9.eE+\-]+)\s*$")


def _sum(text: str, name: str) -> float | None:
    total: float | None = None
    for line in text.splitlines():
        s = line.strip()
        if not s or s.startswith("#"):
            continue
        if not s.startswith(name):
            continue
        nxt = s[len(name):len(name) + 1]
        if nxt not in (" ", "{"):
            continue
        m = _NUM_RE.search(s)
        if m:
            try:
                total = (total or 0.0) + float(m.group(1))
            except ValueError:
                pass
    return total
