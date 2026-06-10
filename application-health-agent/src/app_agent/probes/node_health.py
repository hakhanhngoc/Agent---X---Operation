"""NODE_HEALTH_JSON — generic JSON health endpoint with dot-path assertion.

Config:
  - health_path (default "/health" — auto-try "/healthz" fallback nếu 404)
  - assertions: list[{path: "status", expect: "ok"}] — dotted path against JSON body
                 (vd path="status" hoặc "db.connected"; "expect" so sánh string-equal)
"""

from __future__ import annotations

from typing import Any

from .common import ProbeOutput, _conf_list, _conf_str, base_url, http_get, join_path
from ..models import Issue, ProfileSection


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    burl = base_url(ctx)
    if not burl:
        out.issues.append(
            Issue(
                severity="WARNING",
                category="CONFIG",
                title="No URL/host configured",
                message="NODE_HEALTH_JSON cần URL hoặc host:port của app.",
            )
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    path = _conf_str(cfg, "health_path", "/health") or "/health"
    url = join_path(burl, path)

    http_res, resp = await http_get(url, ctx.timeout_seconds)

    # Fallback /healthz nếu 404 và đang dùng default /health
    if resp is not None and resp.status_code == 404 and path == "/health":
        url = join_path(burl, "/healthz")
        http_res, resp = await http_get(url, ctx.timeout_seconds)

    out.http_probe = http_res

    if http_res.error or resp is None:
        out.issues.append(
            Issue(
                severity="CRITICAL",
                category="HEALTH_JSON",
                title="Health endpoint unreachable",
                message=f"{url}: {http_res.error or 'no response'}",
            )
        )
        out.score_delta -= 60
        out.forced_status = "UNREACHABLE"
        out.sections.append(
            ProfileSection(key="node.health", label="Health endpoint", ok=False,
                           summary=f"Unreachable: {http_res.error}", details={"url": url}))
        return out

    if resp.status_code >= 500:
        out.score_delta -= 50
        out.issues.append(
            Issue(severity="CRITICAL", category="HEALTH_JSON",
                  title=f"HTTP {resp.status_code}", message=url)
        )
    elif resp.status_code >= 400:
        out.score_delta -= 30
        out.issues.append(
            Issue(severity="WARNING", category="HEALTH_JSON",
                  title=f"HTTP {resp.status_code}", message=url)
        )

    try:
        body = resp.json()
    except Exception:  # noqa: BLE001
        body = None

    # Assertions
    assertions = _conf_list(cfg, "assertions")
    assertion_results: list[dict[str, Any]] = []
    all_assertions_ok = True

    if not assertions and body is None:
        # No assertion + non-JSON body — chỉ chấm HTTP
        out.sections.append(
            ProfileSection(
                key="node.health", label="Health endpoint",
                ok=resp.status_code < 400,
                summary=f"HTTP {resp.status_code} · {http_res.response_time_ms} ms",
                details={"url": url, "body_not_json": True},
            )
        )
        return out

    if body is not None and assertions:
        for a in assertions:
            if not isinstance(a, dict):
                continue
            p = a.get("path")
            expect = a.get("expect")
            if not p:
                continue
            actual = _get_path(body, p)
            ok = _eq(actual, expect)
            assertion_results.append({"path": p, "expect": expect, "actual": actual, "ok": ok})
            if not ok:
                all_assertions_ok = False
                out.issues.append(
                    Issue(
                        severity="CRITICAL",
                        category="HEALTH_JSON",
                        title=f"Assertion failed: {p}",
                        message=f"expected={expect!r} actual={actual!r}",
                    )
                )
                out.score_delta -= 40

    out.sections.append(
        ProfileSection(
            key="node.health",
            label="Health endpoint",
            ok=resp.status_code < 400 and all_assertions_ok,
            summary=f"HTTP {resp.status_code} · {len(assertion_results)} assertions"
            + (" · all OK" if all_assertions_ok else " · FAIL"),
            details={"url": url, "assertions": assertion_results, "body_keys": list(body.keys()) if isinstance(body, dict) else None},
        )
    )

    return out


def _get_path(obj: Any, dotted: str) -> Any:
    """Dot path lookup, vd 'db.connected' → obj['db']['connected']."""
    cur = obj
    for part in dotted.split("."):
        if isinstance(cur, dict):
            cur = cur.get(part)
        else:
            return None
        if cur is None:
            return None
    return cur


def _eq(actual: Any, expect: Any) -> bool:
    """So sánh lenient: string vs bool/int — match theo str-stripped lower."""
    if actual is None and expect in (None, ""):
        return True
    if actual is None:
        return False
    if isinstance(actual, bool) and isinstance(expect, bool):
        return actual == expect
    return str(actual).strip().lower() == str(expect).strip().lower()
