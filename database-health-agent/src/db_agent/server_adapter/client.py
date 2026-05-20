"""HTTP client gọi Server Health Agent (port 8001).

DB Agent KHÔNG SSH lại — tận dụng agent đã chạy sẵn. Cho phép truyền
`prefetched_server_reports` từ orchestrator để bỏ qua call này.
"""

from __future__ import annotations

import asyncio
import os
from typing import Any

import httpx
import structlog

log = structlog.get_logger(__name__)


class ServerAgentClient:
    def __init__(self, base_url: str | None = None, timeout: float = 60.0) -> None:
        self.base_url = (
            base_url
            or os.getenv("SERVER_AGENT_URL", "http://127.0.0.1:8001")
        ).rstrip("/")
        self.timeout = timeout
        self.enabled = os.getenv("SERVER_AGENT_ENABLED", "true").lower() not in (
            "0",
            "false",
            "no",
        )

    async def check_server(
        self,
        ip: str,
        username: str,
        password: str | None = None,
        ssh_key_path: str | None = None,
        ssh_port: int = 22,
        os_type: str = "linux",
        hostname: str | None = None,
    ) -> dict[str, Any] | None:
        """Gọi POST /check trên server-health-agent. Trả report dict hoặc None nếu lỗi."""
        if not self.enabled:
            return None

        body: dict[str, Any] = {
            "ip": ip,
            "os_type": os_type,
            "username": username,
            "ssh_port": ssh_port,
            "hostname": hostname,
        }
        if password:
            body["password"] = password
        if ssh_key_path:
            body["ssh_key_path"] = ssh_key_path

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as cli:
                resp = await cli.post(f"{self.base_url}/check", json=body)
                resp.raise_for_status()
                payload = resp.json()
                return payload.get("report")
        except (httpx.HTTPError, asyncio.TimeoutError) as e:
            log.warning("server_agent_call_failed", ip=ip, error=str(e))
            return None
