"""Shared HTTP / TCP probe utilities + ProbeOutput dataclass."""

from __future__ import annotations

import asyncio
import socket
import time
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlparse

import httpx

from ..models import HttpProbeResult, Issue, ProfileSection, TcpProbeResult


@dataclass
class ProbeOutput:
    """Kết quả của 1 probe handler.

    Orchestrator gộp output của profile + extras để tạo HealthReport cuối.
    `score_delta` <= 0 (trừ điểm).
    """

    issues: list[Issue] = field(default_factory=list)
    score_delta: int = 0
    sections: list[ProfileSection] = field(default_factory=list)
    http_probe: HttpProbeResult | None = None
    tcp_probe: TcpProbeResult | None = None
    # Cho phép profile override status (vd actuator status=DOWN ép CRITICAL)
    forced_status: str | None = None


def base_url(ctx) -> str | None:
    """Tính base URL từ context — ưu tiên `url`, fallback host:port."""
    if ctx.url:
        return ctx.url
    if ctx.host and ctx.port:
        # Mặc định http; user nên điền URL đầy đủ nếu là https
        return f"http://{ctx.host}:{ctx.port}"
    return None


def join_path(base: str, path: str) -> str:
    """Ghép base URL + path, tránh double slash."""
    if not path:
        return base
    if path.startswith(("http://", "https://")):
        return path
    return base.rstrip("/") + ("" if path.startswith("/") else "/") + path


def parse_host_port(url: str | None) -> tuple[str | None, int | None]:
    if not url:
        return None, None
    p = urlparse(url)
    if not p.hostname:
        return None, None
    return p.hostname, p.port or (443 if p.scheme == "https" else 80)


async def http_get(
    url: str,
    timeout: float,
    *,
    auth: tuple[str, str] | None = None,
    bearer: str | None = None,
) -> tuple[HttpProbeResult, httpx.Response | None]:
    """Đo + return (HttpProbeResult, raw response). response = None nếu fail."""

    started = time.perf_counter()
    headers: dict[str, str] = {}
    if bearer:
        headers["Authorization"] = f"Bearer {bearer}"
    try:
        async with httpx.AsyncClient(
            timeout=timeout, follow_redirects=True, verify=False
        ) as client:
            resp = await client.get(url, auth=auth, headers=headers)
            elapsed = int((time.perf_counter() - started) * 1000)
            return (
                HttpProbeResult(
                    url=url, status_code=resp.status_code, response_time_ms=elapsed
                ),
                resp,
            )
    except httpx.TimeoutException:
        return HttpProbeResult(url=url, error="timeout"), None
    except httpx.HTTPError as e:
        return HttpProbeResult(url=url, error=str(e)), None
    except Exception as e:  # noqa: BLE001
        return HttpProbeResult(url=url, error=f"{type(e).__name__}: {e}"), None


async def tcp_open(host: str, port: int, timeout: float) -> TcpProbeResult:
    started = time.perf_counter()
    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(host=host, port=port), timeout=timeout
        )
        elapsed = int((time.perf_counter() - started) * 1000)
        writer.close()
        try:
            await writer.wait_closed()
        except Exception:  # noqa: BLE001
            pass
        return TcpProbeResult(host=host, port=port, open=True, response_time_ms=elapsed)
    except asyncio.TimeoutError:
        return TcpProbeResult(host=host, port=port, open=False, error="timeout")
    except (OSError, socket.gaierror) as e:
        return TcpProbeResult(host=host, port=port, open=False, error=str(e))


def _conf_str(config: dict[str, Any], key: str, default: str | None = None) -> str | None:
    v = config.get(key)
    if v is None or (isinstance(v, str) and not v.strip()):
        return default
    return str(v)


def _conf_int(config: dict[str, Any], key: str, default: int | None = None) -> int | None:
    v = config.get(key)
    if v is None or v == "":
        return default
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def _conf_list(config: dict[str, Any], key: str) -> list[Any]:
    v = config.get(key)
    return v if isinstance(v, list) else []
