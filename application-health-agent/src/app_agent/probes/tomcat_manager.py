"""TOMCAT_MANAGER — Tomcat /manager/status?XML=true parse cơ bản.

Config:
  - manager_path (default "/manager/status?XML=true")
  - basic_auth_user, basic_auth_pass (Tomcat manager-status thường require auth)
  - thread_busy_warn_pct (default 80)
"""

from __future__ import annotations

import re

from .common import ProbeOutput, _conf_int, _conf_str, base_url, http_get, join_path
from ..models import Issue, ProfileSection


_RE_THREAD = re.compile(r'<threadInfo[^>]+maxThreads="(\d+)"[^>]+currentThreadCount="(\d+)"[^>]+currentThreadsBusy="(\d+)"')
_RE_JVM = re.compile(r'<memory[^>]+free="(\d+)"[^>]+total="(\d+)"[^>]+max="(\d+)"')


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    burl = base_url(ctx)
    if not burl:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No URL/host configured",
                  message="TOMCAT_MANAGER cần URL hoặc host:port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    path = _conf_str(cfg, "manager_path", "/manager/status?XML=true") or "/manager/status?XML=true"
    url = join_path(burl, path)
    user = _conf_str(cfg, "basic_auth_user")
    pwd = _conf_str(cfg, "basic_auth_pass")
    auth = (user, pwd) if user and pwd else None
    busy_warn_pct = _conf_int(cfg, "thread_busy_warn_pct", 80) or 80

    http_res, resp = await http_get(url, ctx.timeout_seconds, auth=auth)
    out.http_probe = http_res

    if http_res.error or resp is None:
        out.issues.append(
            Issue(severity="CRITICAL", category="TOMCAT",
                  title="Tomcat manager unreachable",
                  message=f"{url}: {http_res.error}"))
        out.score_delta -= 60
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="tomcat.manager", label="Tomcat manager",
            ok=False, summary="Unreachable", details={"url": url}))
        return out

    if resp.status_code in (401, 403):
        out.score_delta -= 60
        out.issues.append(
            Issue(severity="CRITICAL", category="TOMCAT",
                  title=f"Tomcat manager auth ({resp.status_code})",
                  message="Cần basic_auth_user/pass trong config."))
        out.sections.append(ProfileSection(
            key="tomcat.manager", label="Tomcat manager",
            ok=False, summary=f"HTTP {resp.status_code} — auth required",
            details={"url": url}))
        return out

    if resp.status_code != 200:
        out.score_delta -= 40
        out.issues.append(
            Issue(severity="CRITICAL", category="TOMCAT",
                  title=f"HTTP {resp.status_code}", message=url))
        out.sections.append(ProfileSection(
            key="tomcat.manager", label="Tomcat manager",
            ok=False, summary=f"HTTP {resp.status_code}", details={"url": url}))
        return out

    text = resp.text or ""
    details: dict = {"url": url}
    ok = True

    # Thread pool
    tm = _RE_THREAD.search(text)
    if tm:
        max_t, cur_t, busy = int(tm.group(1)), int(tm.group(2)), int(tm.group(3))
        details.update({"thread.max": max_t, "thread.current": cur_t, "thread.busy": busy})
        if max_t > 0:
            busy_pct = busy * 100 // max_t
            details["thread.busy_pct"] = busy_pct
            if busy_pct >= busy_warn_pct:
                ok = False
                out.score_delta -= 25
                out.issues.append(
                    Issue(severity="WARNING", category="TOMCAT",
                          title=f"Thread pool {busy_pct}% busy",
                          message=f"{busy}/{max_t} threads busy (warn≥{busy_warn_pct}%)"))

    # JVM memory
    mm = _RE_JVM.search(text)
    if mm:
        free, total, mx = int(mm.group(1)), int(mm.group(2)), int(mm.group(3))
        used = total - free
        used_pct = used * 100 // mx if mx > 0 else 0
        details.update({"jvm.used_mb": used // (1024 * 1024), "jvm.max_mb": mx // (1024 * 1024),
                        "jvm.used_pct": used_pct})
        if used_pct >= 90:
            ok = False
            out.score_delta -= 20
            out.issues.append(
                Issue(severity="WARNING", category="TOMCAT",
                      title=f"JVM heap {used_pct}% used",
                      message=f"{used // (1024 * 1024)} MB / {mx // (1024 * 1024)} MB"))

    out.sections.append(ProfileSection(
        key="tomcat.manager", label="Tomcat manager",
        ok=ok, summary=f"busy={details.get('thread.busy_pct', '?')}% · heap={details.get('jvm.used_pct', '?')}%",
        details=details))
    return out
