"""GENERIC_HTTP — behavior cũ: HTTP GET URL + TCP probe + chấm theo rule chuẩn."""

from __future__ import annotations

from .common import (
    ProbeOutput,
    base_url,
    http_get,
    parse_host_port,
    tcp_open,
)
from ..models import Issue, ProfileSection


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    burl = base_url(ctx)

    if not burl and not (ctx.host and ctx.port):
        out.issues.append(
            Issue(
                severity="WARNING",
                category="CONFIG",
                title="No probe target configured",
                message="CI không có URL và không có host:port — không thể kiểm tra. Bổ sung trong CMDB.",
            )
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    # HTTP
    if burl:
        http_res, _ = await http_get(burl, ctx.timeout_seconds)
        out.http_probe = http_res
        out.score_delta += _grade_http(http_res, out.issues)
        out.sections.append(
            ProfileSection(
                key="generic.http",
                label="HTTP",
                ok=http_res.error is None and (http_res.status_code or 500) < 400,
                summary=f"HTTP {http_res.status_code} · {http_res.response_time_ms} ms"
                if not http_res.error
                else f"Error: {http_res.error}",
                details={
                    "url": http_res.url,
                    "status_code": http_res.status_code,
                    "response_time_ms": http_res.response_time_ms,
                    "error": http_res.error,
                },
            )
        )

    # TCP — host:port riêng > derive từ URL
    tcp_host, tcp_port = (None, None)
    if ctx.host and ctx.port:
        tcp_host, tcp_port = ctx.host, ctx.port
    elif burl:
        tcp_host, tcp_port = parse_host_port(burl)

    if tcp_host and tcp_port:
        tcp_res = await tcp_open(tcp_host, tcp_port, ctx.timeout_seconds)
        out.tcp_probe = tcp_res
        if not tcp_res.open:
            out.issues.append(
                Issue(
                    severity="CRITICAL",
                    category="TCP",
                    title=f"Port {tcp_port} closed",
                    message=f"{tcp_host}:{tcp_port}: {tcp_res.error or 'connection refused'}",
                )
            )
            out.score_delta -= 40

    return out


def _grade_http(http, issues: list[Issue]) -> int:
    delta = 0
    if http.error:
        issues.append(
            Issue(
                severity="CRITICAL",
                category="HTTP",
                title="HTTP probe failed",
                message=f"{http.url}: {http.error}",
            )
        )
        return -50
    code = http.status_code or 0
    if 200 <= code < 300:
        pass
    elif 300 <= code < 400:
        issues.append(
            Issue(
                severity="INFO",
                category="HTTP",
                title=f"HTTP {code} redirect",
                message=f"{http.url} returned {code}",
            )
        )
        delta -= 5
    elif 400 <= code < 500:
        issues.append(
            Issue(
                severity="WARNING",
                category="HTTP",
                title=f"HTTP {code} client error",
                message=f"{http.url} returned {code}",
            )
        )
        delta -= 30
    else:
        issues.append(
            Issue(
                severity="CRITICAL",
                category="HTTP",
                title=f"HTTP {code} server error",
                message=f"{http.url} returned {code}",
            )
        )
        delta -= 50

    rt = http.response_time_ms or 0
    if rt > 10000:
        issues.append(
            Issue(
                severity="CRITICAL",
                category="LATENCY",
                title="Very slow response",
                message=f"{rt} ms (>10s)",
            )
        )
        delta -= 20
    elif rt > 5000:
        issues.append(
            Issue(
                severity="WARNING",
                category="LATENCY",
                title="Slow response",
                message=f"{rt} ms (>5s)",
            )
        )
        delta -= 10
    return delta
