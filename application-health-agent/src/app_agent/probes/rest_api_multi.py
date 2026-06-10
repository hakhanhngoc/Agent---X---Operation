"""REST_API_MULTI — danh sách endpoint cần check, mỗi cái có ngưỡng riêng.

Config:
  - endpoints: [
      {path: "/api/v1/health", expect_status: 200, max_ms: 1000, label: "health"},
      {path: "/api/v1/users/me", expect_status: 401, max_ms: 500, label: "auth-required"},
    ]

Mỗi endpoint fail (status sai HOẶC chậm) → trừ điểm + issue.
"""

from __future__ import annotations

import asyncio

from .common import ProbeOutput, _conf_int, _conf_list, _conf_str, base_url, http_get, join_path
from ..models import Issue, ProfileSection


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    burl = base_url(ctx)
    if not burl:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No URL/host configured",
                  message="REST_API_MULTI cần URL hoặc host:port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    endpoints = _conf_list(ctx.config or {}, "endpoints")
    if not endpoints:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No endpoints configured",
                  message="REST_API_MULTI cần config.endpoints[]")
        )
        out.score_delta = -50
        return out

    tasks = []
    metas = []
    for ep in endpoints:
        if not isinstance(ep, dict):
            continue
        path = _conf_str(ep, "path", "/") or "/"
        url = join_path(burl, path)
        label = _conf_str(ep, "label") or path
        expect_status = _conf_int(ep, "expect_status", 200) or 200
        max_ms = _conf_int(ep, "max_ms", 5000) or 5000
        metas.append({"label": label, "url": url, "expect_status": expect_status, "max_ms": max_ms})
        tasks.append(http_get(url, ctx.timeout_seconds))

    results = await asyncio.gather(*tasks, return_exceptions=False)

    per_endpoint = []
    overall_ok = True
    for meta, (http_res, _resp) in zip(metas, results):
        ok = True
        msg_parts = []
        if http_res.error:
            ok = False
            msg_parts.append(http_res.error)
            out.score_delta -= 30
            out.issues.append(
                Issue(severity="CRITICAL", category="REST",
                      title=f"[{meta['label']}] unreachable",
                      message=f"{meta['url']}: {http_res.error}"))
        else:
            if http_res.status_code != meta["expect_status"]:
                ok = False
                msg_parts.append(f"status={http_res.status_code} expect={meta['expect_status']}")
                out.score_delta -= 25
                out.issues.append(
                    Issue(severity="CRITICAL", category="REST",
                          title=f"[{meta['label']}] wrong status",
                          message=f"{meta['url']}: HTTP {http_res.status_code} ≠ {meta['expect_status']}"))
            if (http_res.response_time_ms or 0) > meta["max_ms"]:
                ok = False
                msg_parts.append(f"{http_res.response_time_ms}ms > {meta['max_ms']}ms")
                out.score_delta -= 10
                out.issues.append(
                    Issue(severity="WARNING", category="REST",
                          title=f"[{meta['label']}] slow",
                          message=f"{meta['url']}: {http_res.response_time_ms}ms (max {meta['max_ms']})"))
        if not ok:
            overall_ok = False
        per_endpoint.append({
            "label": meta["label"], "url": meta["url"],
            "status_code": http_res.status_code, "response_time_ms": http_res.response_time_ms,
            "expect_status": meta["expect_status"], "max_ms": meta["max_ms"], "ok": ok,
            "error": http_res.error,
        })

    out.sections.append(ProfileSection(
        key="rest.multi", label="REST endpoints",
        ok=overall_ok,
        summary=f"{sum(1 for e in per_endpoint if e['ok'])}/{len(per_endpoint)} OK",
        details={"endpoints": per_endpoint}))
    return out
