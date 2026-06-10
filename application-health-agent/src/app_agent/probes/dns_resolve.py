"""DNS_RESOLVE — cross-cutting extra check.

Config (item trong extras[]):
  - type: "DNS_RESOLVE"
  - host (optional; default ctx.host hoặc parse từ ctx.url)
  - expect_ip (optional) — nếu set, check IP resolve khớp
"""

from __future__ import annotations

import asyncio
import socket
from typing import Any
from urllib.parse import urlparse

from .common import ProbeOutput
from ..models import Issue, ProfileSection


async def run(ctx, item: dict[str, Any]) -> ProbeOutput:
    out = ProbeOutput()

    host = item.get("host") or ctx.host
    if not host and ctx.url:
        p = urlparse(ctx.url)
        host = p.hostname
    if not host:
        out.sections.append(ProfileSection(
            key="extra.dns", label="DNS resolve",
            ok=False, summary="No host configured",
            details={}))
        return out

    expect_ip = item.get("expect_ip")

    def _resolve():
        try:
            return socket.gethostbyname(host), None
        except socket.gaierror as e:
            return None, str(e)

    ip, err = await asyncio.to_thread(_resolve)

    if err:
        out.score_delta -= 25
        out.issues.append(
            Issue(severity="WARNING", category="DNS",
                  title=f"DNS resolve failed: {host}", message=err))
        out.sections.append(ProfileSection(
            key="extra.dns", label="DNS resolve",
            ok=False, summary=f"{host} → {err}",
            details={"host": host, "error": err}))
        return out

    ok = True
    if expect_ip and ip != expect_ip:
        ok = False
        out.score_delta -= 15
        out.issues.append(
            Issue(severity="WARNING", category="DNS",
                  title="DNS IP mismatch",
                  message=f"{host} resolved {ip} (expected {expect_ip})"))

    out.sections.append(ProfileSection(
        key="extra.dns", label="DNS resolve",
        ok=ok, summary=f"{host} → {ip}",
        details={"host": host, "resolved_ip": ip, "expect_ip": expect_ip}))
    return out
