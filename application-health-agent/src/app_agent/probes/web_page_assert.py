"""WEB_PAGE_ASSERT — fetch URL + assert body contains substring or regex.

Config:
  - asset_path (optional, default "" = root URL)
  - body_contains (substring, case-insensitive)
  - body_regex (regex pattern; nếu cả 2 đều set, contains ưu tiên)
"""

from __future__ import annotations

import re

from .common import ProbeOutput, _conf_str, base_url, http_get, join_path
from ..models import Issue, ProfileSection


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    burl = base_url(ctx)
    if not burl:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No URL/host configured",
                  message="WEB_PAGE_ASSERT cần URL hoặc host:port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    path = _conf_str(cfg, "asset_path", "") or ""
    url = join_path(burl, path) if path else burl
    contains = _conf_str(cfg, "body_contains")
    pattern = _conf_str(cfg, "body_regex")

    http_res, resp = await http_get(url, ctx.timeout_seconds)
    out.http_probe = http_res

    if http_res.error or resp is None:
        out.issues.append(
            Issue(severity="CRITICAL", category="WEB",
                  title="Page unreachable",
                  message=f"{url}: {http_res.error}"))
        out.score_delta -= 60
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(key="web.assert", label="Web page",
                                           ok=False, summary="Unreachable", details={"url": url}))
        return out

    ok = 200 <= resp.status_code < 400
    if not ok:
        out.score_delta -= 40 if resp.status_code >= 500 else 20
        out.issues.append(
            Issue(severity="CRITICAL" if resp.status_code >= 500 else "WARNING",
                  category="WEB", title=f"HTTP {resp.status_code}", message=url)
        )

    body = resp.text or ""
    assertion_msg = None
    if contains:
        if contains.lower() not in body.lower():
            ok = False
            assertion_msg = f"Body không chứa '{contains}'"
            out.score_delta -= 30
            out.issues.append(
                Issue(severity="CRITICAL", category="WEB",
                      title="Body assertion failed", message=assertion_msg)
            )
    elif pattern:
        try:
            if not re.search(pattern, body, re.IGNORECASE):
                ok = False
                assertion_msg = f"Body không khớp regex '{pattern}'"
                out.score_delta -= 30
                out.issues.append(
                    Issue(severity="CRITICAL", category="WEB",
                          title="Body regex failed", message=assertion_msg)
                )
        except re.error as e:
            assertion_msg = f"Regex invalid: {e}"
            ok = False
            out.issues.append(
                Issue(severity="WARNING", category="CONFIG",
                      title="Invalid body_regex", message=str(e)))

    out.sections.append(ProfileSection(
        key="web.assert", label="Web page assert",
        ok=ok, summary=assertion_msg or f"HTTP {resp.status_code} · body {len(body)}B",
        details={"url": url, "status_code": resp.status_code, "body_length": len(body),
                 "contains": contains, "regex": pattern}))
    return out
