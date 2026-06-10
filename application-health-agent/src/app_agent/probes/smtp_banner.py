"""SMTP_BANNER — TCP open + đọc greeting + EHLO/HELO + QUIT.

Hỗ trợ cả SMTP truyền thống (port 25/587) và mailhog (1025).

Config:
  - ehlo_hostname (default "agentx.local") — gửi trong EHLO
  - require_starttls (bool, default false) — fail nếu server không advertise STARTTLS
"""

from __future__ import annotations

import asyncio

from .common import ProbeOutput, _conf_str, tcp_open
from ..models import Issue, ProfileSection


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    host = ctx.host
    port = ctx.port
    if not host or not port:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No host/port configured",
                  message="SMTP_BANNER cần host + port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    ehlo_host = _conf_str(cfg, "ehlo_hostname", "agentx.local") or "agentx.local"
    require_starttls = bool((cfg or {}).get("require_starttls", False))
    timeout = float(ctx.timeout_seconds or 10)

    out.tcp_probe = await tcp_open(host, port, timeout)
    if not out.tcp_probe.open:
        out.issues.append(
            Issue(severity="CRITICAL", category="SMTP",
                  title="SMTP port closed",
                  message=f"{host}:{port}: {out.tcp_probe.error}")
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="smtp.banner", label="SMTP banner",
            ok=False, summary=f"port closed · {out.tcp_probe.error}", details={}))
        return out

    details: dict = {"host": host, "port": port}
    ok = True
    summary_parts: list[str] = []

    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(host=host, port=port), timeout=timeout
        )
    except Exception as e:  # noqa: BLE001
        out.issues.append(
            Issue(severity="CRITICAL", category="SMTP",
                  title="Cannot open SMTP socket",
                  message=str(e))
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        return out

    try:
        # 220 banner
        banner = await asyncio.wait_for(reader.readline(), timeout=timeout)
        banner_s = banner.decode("utf-8", errors="replace").rstrip()
        details["banner"] = banner_s
        if not banner_s.startswith("220"):
            out.issues.append(
                Issue(severity="CRITICAL", category="SMTP",
                      title="No 220 greeting",
                      message=f"got: {banner_s!r}")
            )
            out.score_delta -= 60
            ok = False
        else:
            summary_parts.append("220 OK")

        # EHLO (multi-line)
        writer.write(f"EHLO {ehlo_host}\r\n".encode())
        await writer.drain()
        ehlo_lines = await _read_smtp_block(reader, timeout)
        details["ehlo_response"] = "\n".join(ehlo_lines)

        if not ehlo_lines or not ehlo_lines[0].startswith("250"):
            # Thử HELO fallback (mailhog đôi khi không support EHLO)
            writer.write(f"HELO {ehlo_host}\r\n".encode())
            await writer.drain()
            helo_lines = await _read_smtp_block(reader, timeout)
            details["helo_response"] = "\n".join(helo_lines)
            if not helo_lines or not helo_lines[0].startswith("250"):
                out.issues.append(
                    Issue(severity="WARNING", category="SMTP",
                          title="EHLO/HELO did not return 250",
                          message=f"first line: {(ehlo_lines or helo_lines or ['<empty>'])[0]}")
                )
                out.score_delta -= 30
                ok = False
            else:
                summary_parts.append("HELO 250")
        else:
            summary_parts.append("EHLO 250")
            # Parse capabilities: dòng đầu là "250-<host>", các dòng sau "250-CAP"/"250 CAP"
            caps: list[str] = []
            for ln in ehlo_lines[1:]:
                if len(ln) >= 4:
                    caps.append(ln[4:].strip())
            details["capabilities"] = caps
            has_starttls = any(c.upper() == "STARTTLS" for c in caps)
            details["starttls_supported"] = has_starttls
            if require_starttls and not has_starttls:
                out.issues.append(
                    Issue(severity="WARNING", category="SMTP",
                          title="STARTTLS not advertised",
                          message="require_starttls=true nhưng server không hỗ trợ")
                )
                out.score_delta -= 20
                ok = False

        # QUIT
        try:
            writer.write(b"QUIT\r\n")
            await writer.drain()
            quit_line = await asyncio.wait_for(reader.readline(), timeout=2)
            details["quit_response"] = quit_line.decode("utf-8", errors="replace").rstrip()
        except Exception:  # noqa: BLE001
            pass
    except asyncio.TimeoutError:
        out.issues.append(
            Issue(severity="CRITICAL", category="SMTP",
                  title="Timeout reading SMTP response",
                  message=f"{host}:{port}")
        )
        out.score_delta -= 50
        ok = False
    except Exception as e:  # noqa: BLE001
        out.issues.append(
            Issue(severity="CRITICAL", category="SMTP",
                  title="SMTP protocol error",
                  message=f"{type(e).__name__}: {e}")
        )
        out.score_delta -= 50
        ok = False
    finally:
        try:
            writer.close()
            await writer.wait_closed()
        except Exception:  # noqa: BLE001
            pass

    out.sections.append(ProfileSection(
        key="smtp.banner", label="SMTP banner / EHLO",
        ok=ok,
        summary=" · ".join(summary_parts) if summary_parts else "OK",
        details=details,
    ))
    return out


async def _read_smtp_block(reader: asyncio.StreamReader, timeout: float) -> list[str]:
    """Đọc multi-line response: dòng dấu '-' là continuation, dấu ' ' là last."""
    lines: list[str] = []
    while True:
        ln = await asyncio.wait_for(reader.readline(), timeout=timeout)
        if not ln:
            break
        s = ln.decode("utf-8", errors="replace").rstrip()
        lines.append(s)
        # 250-XYZ → còn nữa; 250 XYZ → hết
        if len(s) >= 4 and s[3] == " ":
            break
        if len(s) < 4:
            break
    return lines
