"""NGINX_STATUS — fetch ngx_http_stub_status_module output, parse + threshold.

Output mẫu:
    Active connections: 291
    server accepts handled requests
     16630948 16630948 31070465
    Reading: 6 Writing: 179 Waiting: 106

Config:
  - status_path (default "/nginx_status")
  - max_active_connections (warn if > value)
"""

from __future__ import annotations

import re

from .common import ProbeOutput, _conf_int, _conf_str, base_url, http_get, join_path
from ..models import Issue, ProfileSection


_RE_ACTIVE = re.compile(r"Active connections:\s+(\d+)")
_RE_RWW = re.compile(r"Reading:\s+(\d+)\s+Writing:\s+(\d+)\s+Waiting:\s+(\d+)")
_RE_AHR = re.compile(r"^\s*(\d+)\s+(\d+)\s+(\d+)\s*$", re.MULTILINE)


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    burl = base_url(ctx)
    if not burl:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No URL/host configured",
                  message="NGINX_STATUS cần URL hoặc host:port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    path = _conf_str(cfg, "status_path", "/nginx_status") or "/nginx_status"
    url = join_path(burl, path)
    max_active = _conf_int(cfg, "max_active_connections")

    http_res, resp = await http_get(url, ctx.timeout_seconds)
    out.http_probe = http_res

    if http_res.error or resp is None:
        out.issues.append(
            Issue(severity="CRITICAL", category="NGINX",
                  title="nginx_status unreachable",
                  message=f"{url}: {http_res.error}")
        )
        out.score_delta -= 60
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="nginx.status", label="Nginx stub_status",
            ok=False, summary=f"Unreachable: {http_res.error}", details={"url": url}))
        return out

    if resp.status_code != 200:
        out.issues.append(
            Issue(severity="WARNING", category="NGINX",
                  title=f"nginx_status HTTP {resp.status_code}",
                  message=f"{url}: stub_status module có thể chưa bật")
        )
        out.score_delta -= 40
        out.sections.append(ProfileSection(
            key="nginx.status", label="Nginx stub_status",
            ok=False, summary=f"HTTP {resp.status_code}", details={"url": url}))
        return out

    text = resp.text
    active = _int1(_RE_ACTIVE, text)
    reading, writing, waiting = _int3(_RE_RWW, text)
    accepts, handled, total_requests = _int3(_RE_AHR, text)

    details = {
        "url": url,
        "active_connections": active,
        "reading": reading,
        "writing": writing,
        "waiting": waiting,
        "accepts": accepts,
        "handled": handled,
        "total_requests": total_requests,
    }

    ok = True
    if max_active is not None and active is not None and active > max_active:
        out.issues.append(
            Issue(severity="WARNING", category="NGINX",
                  title="High active connections",
                  message=f"{active} > threshold {max_active}")
        )
        out.score_delta -= 15
        ok = False

    # handled < accepts → connection drops (refused)
    if accepts and handled is not None and accepts - handled > 0:
        dropped = accepts - handled
        out.issues.append(
            Issue(severity="WARNING", category="NGINX",
                  title=f"{dropped} connection drops",
                  message="accepts - handled > 0 (resource limit hit)")
        )
        out.score_delta -= 10
        ok = False

    out.sections.append(ProfileSection(
        key="nginx.status", label="Nginx stub_status",
        ok=ok, summary=f"active={active} · req={total_requests}",
        details=details))
    return out


def _int1(rx, text):
    m = rx.search(text)
    return int(m.group(1)) if m else None


def _int3(rx, text):
    m = rx.search(text)
    return (int(m.group(1)), int(m.group(2)), int(m.group(3))) if m else (None, None, None)
