"""PROMETHEUS_METRICS — fetch /metrics text format + extract specific metric.

Config:
  - metrics_path (default "/metrics")
  - metrics: [
      {name: "up", expect: 1, op: "=="},          # gauge = expected
      {name: "process_resident_memory_bytes", op: "<=", threshold: 2147483648},
    ]
"""

from __future__ import annotations

import re

from .common import ProbeOutput, _conf_list, _conf_str, base_url, http_get, join_path
from ..models import Issue, ProfileSection


def _parse_prom(text: str) -> dict[str, float]:
    """Trả {metric_name: value} — chỉ lấy dòng giá trị (bỏ # HELP / # TYPE).
    Bỏ qua label — lấy giá trị đầu cho mỗi metric_name."""
    out: dict[str, float] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        # name{...} value [timestamp]
        m = re.match(r"^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{[^}]*\})?\s+([\-+0-9.eE]+|NaN|\+Inf|-Inf)", line)
        if not m:
            continue
        name = m.group(1)
        val_s = m.group(3)
        try:
            val = float(val_s) if val_s not in ("NaN", "+Inf", "-Inf") else float("nan")
        except ValueError:
            continue
        if name not in out:
            out[name] = val
    return out


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    burl = base_url(ctx)
    if not burl:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No URL/host configured",
                  message="PROMETHEUS_METRICS cần URL hoặc host:port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    path = _conf_str(cfg, "metrics_path", "/metrics") or "/metrics"
    url = join_path(burl, path)

    http_res, resp = await http_get(url, ctx.timeout_seconds)
    out.http_probe = http_res

    if http_res.error or resp is None:
        out.issues.append(
            Issue(severity="CRITICAL", category="PROMETHEUS",
                  title="/metrics unreachable",
                  message=f"{url}: {http_res.error}"))
        out.score_delta -= 60
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="prometheus.metrics", label="Prometheus metrics",
            ok=False, summary="Unreachable", details={"url": url}))
        return out

    if resp.status_code != 200:
        out.score_delta -= 40
        out.issues.append(
            Issue(severity="CRITICAL", category="PROMETHEUS",
                  title=f"HTTP {resp.status_code}", message=url))
        out.sections.append(ProfileSection(
            key="prometheus.metrics", label="Prometheus metrics",
            ok=False, summary=f"HTTP {resp.status_code}", details={"url": url}))
        return out

    parsed = _parse_prom(resp.text or "")
    checks = _conf_list(cfg, "metrics")
    check_results: list[dict] = []
    ok = True

    for c in checks:
        if not isinstance(c, dict):
            continue
        name = c.get("name")
        op = (c.get("op") or "==").strip()
        threshold = c.get("threshold")
        if threshold is None:
            threshold = c.get("expect")  # alias
        if not name:
            continue
        actual = parsed.get(name)
        cr = {"name": name, "op": op, "threshold": threshold, "actual": actual, "ok": False}
        if actual is None:
            cr["error"] = "metric not found"
            out.issues.append(
                Issue(severity="WARNING", category="PROMETHEUS",
                      title=f"Metric '{name}' missing", message=url))
            out.score_delta -= 15
            ok = False
        else:
            try:
                t = float(threshold) if threshold is not None else 0.0
            except (TypeError, ValueError):
                t = 0.0
            passed = _cmp(actual, op, t)
            cr["ok"] = passed
            if not passed:
                ok = False
                out.score_delta -= 30
                out.issues.append(
                    Issue(severity="CRITICAL", category="PROMETHEUS",
                          title=f"{name} {op} {threshold} failed",
                          message=f"actual={actual}"))
        check_results.append(cr)

    out.sections.append(ProfileSection(
        key="prometheus.metrics", label="Prometheus metrics",
        ok=ok and bool(check_results),
        summary=f"{sum(1 for r in check_results if r['ok'])}/{len(check_results)} OK"
        if check_results else "No metrics configured",
        details={"url": url, "checks": check_results}))
    return out


def _cmp(actual: float, op: str, threshold: float) -> bool:
    try:
        if op == "==":
            return abs(actual - threshold) < 1e-9
        if op in ("!=", "<>"):
            return abs(actual - threshold) >= 1e-9
        if op == "<":
            return actual < threshold
        if op == "<=":
            return actual <= threshold
        if op == ">":
            return actual > threshold
        if op == ">=":
            return actual >= threshold
    except Exception:  # noqa: BLE001
        return False
    return False
