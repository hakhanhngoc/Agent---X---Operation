"""SPRING_BOOT_ACTUATOR — Java/Spring health check qua actuator endpoint.

Config support:
  - actuator_path (default "/actuator/health")
  - basic_auth_user, basic_auth_pass  → HTTP Basic
  - bearer_token  → Authorization: Bearer ...
  - info_path (optional, default null) → fetch version từ /actuator/info
  - expected_components (list) → bắt buộc các component này phải có status=UP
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
                message="SPRING_BOOT_ACTUATOR cần URL hoặc host:port của app.",
            )
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg: dict[str, Any] = ctx.config or {}
    path = _conf_str(cfg, "actuator_path", "/actuator/health") or "/actuator/health"
    health_url = join_path(burl, path)

    auth = None
    user = _conf_str(cfg, "basic_auth_user")
    pwd = _conf_str(cfg, "basic_auth_pass")
    if user and pwd:
        auth = (user, pwd)
    bearer = _conf_str(cfg, "bearer_token")

    http_res, resp = await http_get(health_url, ctx.timeout_seconds, auth=auth, bearer=bearer)
    out.http_probe = http_res

    # Network/timeout
    if http_res.error or resp is None:
        out.issues.append(
            Issue(
                severity="CRITICAL",
                category="ACTUATOR",
                title="Actuator unreachable",
                message=f"{health_url}: {http_res.error or 'no response'}",
            )
        )
        out.score_delta -= 70
        out.forced_status = "UNREACHABLE"
        out.sections.append(
            ProfileSection(
                key="spring.actuator",
                label="Spring Actuator",
                ok=False,
                summary=f"Unreachable: {http_res.error or 'no response'}",
                details={"url": health_url},
            )
        )
        return out

    # 401/403 — credential sai
    if resp.status_code in (401, 403):
        out.issues.append(
            Issue(
                severity="CRITICAL",
                category="ACTUATOR",
                title=f"Actuator auth required ({resp.status_code})",
                message=f"{health_url}: cần basic_auth_user/pass hoặc bearer_token trong config.",
            )
        )
        out.score_delta -= 60
        out.sections.append(
            ProfileSection(
                key="spring.actuator",
                label="Spring Actuator",
                ok=False,
                summary=f"HTTP {resp.status_code} — credential thiếu hoặc sai",
                details={"url": health_url, "status_code": resp.status_code},
            )
        )
        return out

    if resp.status_code >= 500:
        out.issues.append(
            Issue(
                severity="CRITICAL",
                category="ACTUATOR",
                title=f"Actuator HTTP {resp.status_code}",
                message=f"{health_url}: server error",
            )
        )
        out.score_delta -= 60

    # Parse JSON body
    try:
        body = resp.json()
    except Exception as e:  # noqa: BLE001
        out.issues.append(
            Issue(
                severity="CRITICAL",
                category="ACTUATOR",
                title="Actuator body not JSON",
                message=str(e),
            )
        )
        out.score_delta -= 50
        out.sections.append(
            ProfileSection(
                key="spring.actuator",
                label="Spring Actuator",
                ok=False,
                summary="Body không phải JSON",
                details={"url": health_url, "status_code": resp.status_code},
            )
        )
        return out

    status = (body.get("status") or "").upper()
    components: dict[str, Any] = body.get("components") or body.get("details") or {}

    # Overall status
    component_summary: dict[str, str] = {}
    for name, info in components.items():
        if isinstance(info, dict):
            sub_status = (info.get("status") or "").upper()
            component_summary[name] = sub_status
            if sub_status not in ("UP", "UNKNOWN", ""):
                out.issues.append(
                    Issue(
                        severity="CRITICAL",
                        category="ACTUATOR",
                        title=f"Component '{name}' status={sub_status}",
                        message=_fmt_component_details(info),
                    )
                )

    ok = status == "UP"
    if not ok:
        if status == "DOWN":
            out.score_delta -= 70
            out.forced_status = "CRITICAL"
            out.issues.append(
                Issue(
                    severity="CRITICAL",
                    category="ACTUATOR",
                    title="Actuator status=DOWN",
                    message=f"Application reported DOWN at {health_url}",
                )
            )
        elif status in ("OUT_OF_SERVICE", "DEGRADED"):
            out.score_delta -= 40
            out.issues.append(
                Issue(
                    severity="WARNING",
                    category="ACTUATOR",
                    title=f"Actuator status={status}",
                    message=health_url,
                )
            )

    # Expected components — config force check
    expected = _conf_list(cfg, "expected_components")
    for name in expected:
        if not isinstance(name, str):
            continue
        info = components.get(name)
        if info is None:
            out.issues.append(
                Issue(
                    severity="WARNING",
                    category="ACTUATOR",
                    title=f"Expected component '{name}' missing",
                    message=f"Cấu hình expected_components yêu cầu '{name}' nhưng actuator không trả.",
                )
            )
            out.score_delta -= 15
        elif isinstance(info, dict) and (info.get("status") or "").upper() != "UP":
            # Đã add issue ở loop trước; chỉ làm score nặng hơn vì nó là expected
            out.score_delta -= 10

    out.sections.append(
        ProfileSection(
            key="spring.actuator",
            label="Spring Actuator /health",
            ok=ok and all(s in ("UP", "UNKNOWN", "") for s in component_summary.values()),
            summary=f"status={status or 'UNKNOWN'} · {len(component_summary)} components",
            details={
                "url": health_url,
                "status": status,
                "components": component_summary,
            },
        )
    )

    # Optional /actuator/info
    info_path = _conf_str(cfg, "info_path")
    if info_path:
        info_url = join_path(burl, info_path)
        _info_res, info_resp = await http_get(info_url, ctx.timeout_seconds, auth=auth, bearer=bearer)
        info_body: dict[str, Any] = {}
        if info_resp is not None and info_resp.status_code == 200:
            try:
                info_body = info_resp.json() or {}
            except Exception:  # noqa: BLE001
                info_body = {}
        # Trích vài field thường gặp
        flat = _flatten_info(info_body)
        out.sections.append(
            ProfileSection(
                key="spring.info",
                label="Spring Actuator /info",
                ok=info_resp is not None and info_resp.status_code == 200,
                summary=flat.get("app.version") or flat.get("build.version") or "—",
                details=flat,
            )
        )

    return out


def _fmt_component_details(info: dict[str, Any]) -> str:
    """Format details dict thành 1 dòng ngắn cho issue.message."""
    parts: list[str] = []
    details = info.get("details") or {}
    if not isinstance(details, dict):
        return str(info)
    for k, v in details.items():
        parts.append(f"{k}={v}")
        if len(parts) >= 4:
            parts.append("…")
            break
    return ", ".join(parts) or str(info)


def _flatten_info(info: dict[str, Any], prefix: str = "") -> dict[str, str]:
    """Flatten 2-level info JSON → {dotted_key: stringified}."""
    out: dict[str, str] = {}
    for k, v in info.items():
        key = f"{prefix}{k}" if not prefix else f"{prefix}.{k}"
        if isinstance(v, dict):
            out.update(_flatten_info(v, key))
        else:
            out[key] = str(v) if v is not None else "—"
        if len(out) >= 20:
            break
    return out
