"""TLS_CERT_EXPIRY (extra) — connect TLS, parse certificate notAfter.

Config (item trong extras[]):
  - type: "TLS_CERT_EXPIRY"
  - host (optional; default ctx.host hoặc parse từ ctx.url)
  - port (optional; default 443)
  - sni (optional; default = host)
  - warn_days (default 30) — WARNING nếu <= ngưỡng này
  - critical_days (default 7) — CRITICAL nếu <= ngưỡng này
"""

from __future__ import annotations

import asyncio
import socket
import ssl
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

from .common import ProbeOutput
from ..models import Issue, ProfileSection


async def run(ctx, item: dict[str, Any]) -> ProbeOutput:
    out = ProbeOutput()

    host = item.get("host") or ctx.host
    port = item.get("port")
    if not host and ctx.url:
        p = urlparse(ctx.url)
        host = p.hostname
        if port is None and p.port:
            port = p.port
    if not host:
        out.sections.append(ProfileSection(
            key="extra.tls_cert", label="TLS cert expiry",
            ok=False, summary="No host configured", details={}))
        return out
    try:
        port = int(port) if port else 443
    except (TypeError, ValueError):
        port = 443

    sni = item.get("sni") or host
    try:
        warn_days = int(item.get("warn_days", 30))
    except (TypeError, ValueError):
        warn_days = 30
    try:
        crit_days = int(item.get("critical_days", 7))
    except (TypeError, ValueError):
        crit_days = 7

    timeout = float(ctx.timeout_seconds or 10)

    def _fetch_cert():
        ctxssl = ssl.create_default_context()
        ctxssl.check_hostname = False
        ctxssl.verify_mode = ssl.CERT_NONE
        try:
            with socket.create_connection((host, port), timeout=timeout) as sock:
                with ctxssl.wrap_socket(sock, server_hostname=sni) as ss:
                    return ss.getpeercert(binary_form=False), ss.getpeercert(binary_form=True), None
        except Exception as e:  # noqa: BLE001
            return None, None, f"{type(e).__name__}: {e}"

    cert, _der, err = await asyncio.to_thread(_fetch_cert)

    if err:
        out.score_delta -= 30
        out.issues.append(
            Issue(severity="WARNING", category="TLS",
                  title="Cannot fetch TLS cert",
                  message=f"{host}:{port}: {err}"))
        out.sections.append(ProfileSection(
            key="extra.tls_cert", label="TLS cert expiry",
            ok=False, summary=err,
            details={"host": host, "port": port}))
        return out

    # cert dict không phải lúc nào cũng populated khi verify_mode=CERT_NONE.
    # Thử dùng SSL.PEM nếu cert rỗng → fallback parse từ DER qua ssl.DER_cert_to_PEM_cert.
    if not cert:
        # Lấy lại với context verify để có dict
        cert, err2 = await asyncio.to_thread(_fetch_cert_verified, host, port, sni, timeout)
        if not cert and err2:
            # Vẫn không lấy được dict → fail open
            out.score_delta -= 20
            out.issues.append(
                Issue(severity="WARNING", category="TLS",
                      title="Cert returned but cannot parse",
                      message=err2))
            out.sections.append(ProfileSection(
                key="extra.tls_cert", label="TLS cert expiry",
                ok=False, summary=err2,
                details={"host": host, "port": port}))
            return out

    not_after = cert.get("notAfter") if cert else None
    subject = _flatten_dn(cert.get("subject") if cert else None)
    issuer = _flatten_dn(cert.get("issuer") if cert else None)
    sans = _extract_san(cert.get("subjectAltName") if cert else None)

    if not not_after:
        out.score_delta -= 15
        out.sections.append(ProfileSection(
            key="extra.tls_cert", label="TLS cert expiry",
            ok=False, summary="notAfter missing",
            details={"host": host, "port": port, "subject": subject}))
        return out

    try:
        expiry = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
    except ValueError:
        out.score_delta -= 10
        out.sections.append(ProfileSection(
            key="extra.tls_cert", label="TLS cert expiry",
            ok=False, summary=f"unparseable: {not_after}",
            details={"host": host, "port": port, "notAfter_raw": not_after}))
        return out

    now = datetime.now(timezone.utc)
    days_left = int((expiry - now).total_seconds() // 86400)

    ok = True
    summary = f"expires in {days_left}d ({not_after})"
    if days_left < 0:
        out.score_delta -= 50
        out.issues.append(
            Issue(severity="CRITICAL", category="TLS",
                  title="Certificate EXPIRED",
                  message=f"{host}:{port} expired {-days_left}d ago"))
        ok = False
    elif days_left <= crit_days:
        out.score_delta -= 30
        out.issues.append(
            Issue(severity="CRITICAL", category="TLS",
                  title="Cert expiring very soon",
                  message=f"{host}:{port} expires in {days_left}d"))
        ok = False
    elif days_left <= warn_days:
        out.score_delta -= 10
        out.issues.append(
            Issue(severity="WARNING", category="TLS",
                  title="Cert expiring soon",
                  message=f"{host}:{port} expires in {days_left}d"))
        ok = False

    out.sections.append(ProfileSection(
        key="extra.tls_cert", label="TLS cert expiry",
        ok=ok, summary=summary,
        details={
            "host": host, "port": port, "sni": sni,
            "not_after": not_after,
            "days_left": days_left,
            "subject": subject,
            "issuer": issuer,
            "san": sans,
        }))
    return out


def _fetch_cert_verified(host: str, port: int, sni: str, timeout: float):
    ctxssl = ssl.create_default_context()
    try:
        with socket.create_connection((host, port), timeout=timeout) as sock:
            with ctxssl.wrap_socket(sock, server_hostname=sni) as ss:
                return ss.getpeercert(), None
    except Exception as e:  # noqa: BLE001
        return None, f"{type(e).__name__}: {e}"


def _flatten_dn(dn) -> str:
    """Convert ((('CN','example.com'),),(...)) → 'CN=example.com'."""
    if not dn:
        return ""
    parts: list[str] = []
    for rdn in dn:
        for attr in rdn:
            if isinstance(attr, tuple) and len(attr) == 2:
                parts.append(f"{attr[0]}={attr[1]}")
    return ", ".join(parts)


def _extract_san(san) -> list[str]:
    if not san:
        return []
    return [f"{k}:{v}" for k, v in san]
