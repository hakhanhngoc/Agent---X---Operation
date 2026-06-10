"""DOCKER_CONTAINER_STATE (extra) — kiểm tra container running/healthy qua Docker HTTP API.

**Pilot caveat**: Docker socket thường ở `unix:///var/run/docker.sock` (Linux/Mac).
Trên Windows: `npipe:////./pipe/docker_engine`. Agent chỉ thấy được nếu chạy
**cùng host** với Docker daemon hoặc daemon đã expose TCP port (vd `tcp://x:2375`).

Phase 5.5+ sẽ thay implementation bằng SSH exec `docker inspect`.

Config (item trong extras[]):
  - type: "DOCKER_CONTAINER_STATE"
  - container (optional; default ctx.container_name)
  - daemon_url (optional; default "http://localhost:2375" hoặc unix socket)
"""

from __future__ import annotations

import os
from typing import Any

from .common import ProbeOutput
from ..models import Issue, ProfileSection


async def run(ctx, item: dict[str, Any]) -> ProbeOutput:
    out = ProbeOutput()

    container = item.get("container") or ctx.container_name
    if not container:
        out.sections.append(ProfileSection(
            key="extra.docker", label="Docker container state",
            ok=False, summary="No container name configured", details={}))
        return out

    daemon_url = item.get("daemon_url") or os.environ.get("DOCKER_HOST") or "http://localhost:2375"

    # Hỗ trợ TCP daemon (http://...). Unix socket / npipe nằm ngoài scope pilot.
    if not daemon_url.startswith(("http://", "https://")):
        out.sections.append(ProfileSection(
            key="extra.docker", label="Docker container state",
            ok=False,
            summary="daemon_url phải là http(s):// — unix socket chưa hỗ trợ pilot",
            details={"container": container, "daemon_url": daemon_url}))
        out.score_delta -= 5
        return out

    try:
        import httpx  # type: ignore
    except ImportError:
        out.sections.append(ProfileSection(
            key="extra.docker", label="Docker container state",
            ok=False, summary="httpx not installed",
            details={"container": container}))
        return out

    timeout = float(ctx.timeout_seconds or 10)
    url = f"{daemon_url.rstrip('/')}/containers/{container}/json"

    try:
        async with httpx.AsyncClient(timeout=timeout, verify=False) as client:
            r = await client.get(url)
    except Exception as e:  # noqa: BLE001
        out.score_delta -= 15
        out.issues.append(
            Issue(severity="WARNING", category="DOCKER",
                  title="Cannot reach Docker daemon",
                  message=f"{daemon_url}: {type(e).__name__}: {e}"))
        out.sections.append(ProfileSection(
            key="extra.docker", label="Docker container state",
            ok=False, summary=f"daemon unreachable: {e}",
            details={"container": container, "daemon_url": daemon_url}))
        return out

    if r.status_code == 404:
        out.score_delta -= 50
        out.issues.append(
            Issue(severity="CRITICAL", category="DOCKER",
                  title="Container not found",
                  message=f"container '{container}' không tồn tại trên daemon"))
        out.sections.append(ProfileSection(
            key="extra.docker", label="Docker container state",
            ok=False, summary="not found",
            details={"container": container}))
        return out

    if r.status_code != 200:
        out.score_delta -= 20
        out.issues.append(
            Issue(severity="WARNING", category="DOCKER",
                  title=f"Daemon HTTP {r.status_code}",
                  message=r.text[:200]))
        out.sections.append(ProfileSection(
            key="extra.docker", label="Docker container state",
            ok=False, summary=f"HTTP {r.status_code}",
            details={"container": container}))
        return out

    info = r.json()
    state = info.get("State", {}) or {}
    status = state.get("Status")  # running, exited, paused, restarting, ...
    running = bool(state.get("Running", False))
    health = (state.get("Health") or {}).get("Status")  # healthy, unhealthy, starting; None nếu không healthcheck
    restart_count = info.get("RestartCount", 0)
    started_at = state.get("StartedAt")
    exit_code = state.get("ExitCode")
    image = info.get("Config", {}).get("Image")

    details: dict = {
        "container": container,
        "status": status,
        "running": running,
        "health": health,
        "restart_count": restart_count,
        "started_at": started_at,
        "exit_code": exit_code,
        "image": image,
    }

    ok = True
    summary_parts = [f"status={status}"]

    if not running:
        out.score_delta -= 60
        out.issues.append(
            Issue(severity="CRITICAL", category="DOCKER",
                  title=f"Container not running ({status})",
                  message=f"exit_code={exit_code}"))
        ok = False
    if health == "unhealthy":
        out.score_delta -= 50
        out.issues.append(
            Issue(severity="CRITICAL", category="DOCKER",
                  title="Container reports unhealthy",
                  message="docker healthcheck failed"))
        ok = False
    elif health == "starting":
        out.score_delta -= 10
        summary_parts.append("starting")
    elif health == "healthy":
        summary_parts.append("healthy")

    if restart_count and restart_count > 5:
        out.score_delta -= 10
        out.issues.append(
            Issue(severity="WARNING", category="DOCKER",
                  title=f"High restart count: {restart_count}",
                  message="container has been restarting"))
        ok = False

    out.sections.append(ProfileSection(
        key="extra.docker", label="Docker container state",
        ok=ok, summary=" · ".join(summary_parts), details=details))
    return out
