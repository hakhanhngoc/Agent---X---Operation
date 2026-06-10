"""REDIS_PING — gửi PING + INFO qua RESP protocol (raw socket, không cần lib).

Config:
  - password (optional): nếu Redis có AUTH
  - db (default 0)
  - max_used_memory_mb (warn if used_memory_human > threshold)
  - max_connected_clients (warn if > threshold)
"""

from __future__ import annotations

import asyncio

from .common import ProbeOutput, _conf_int, _conf_str, tcp_open
from ..models import Issue, ProfileSection


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    host = ctx.host
    port = ctx.port
    if not host or not port:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No host/port configured",
                  message="REDIS_PING cần host + port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    password = _conf_str(cfg, "password")
    max_mem_mb = _conf_int(cfg, "max_used_memory_mb")
    max_clients = _conf_int(cfg, "max_connected_clients")
    timeout = float(ctx.timeout_seconds or 10)

    # Probe TCP (đo response_time)
    out.tcp_probe = await tcp_open(host, port, timeout)
    if not out.tcp_probe.open:
        out.issues.append(
            Issue(severity="CRITICAL", category="REDIS",
                  title="Redis port closed",
                  message=f"{host}:{port}: {out.tcp_probe.error}")
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="redis.ping", label="Redis PING",
            ok=False, summary=f"port closed · {out.tcp_probe.error}", details={}))
        return out

    # Mở socket riêng để gửi command
    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(host=host, port=port), timeout=timeout
        )
    except Exception as e:  # noqa: BLE001
        out.issues.append(
            Issue(severity="CRITICAL", category="REDIS",
                  title="Cannot connect",
                  message=f"{host}:{port}: {e}")
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        return out

    details: dict = {"host": host, "port": port}
    ok = True
    summary_parts: list[str] = []

    try:
        # AUTH nếu có password
        if password:
            await _send(writer, ["AUTH", password])
            auth_resp = await _read_reply(reader, timeout)
            if not _is_ok(auth_resp):
                out.issues.append(
                    Issue(severity="CRITICAL", category="REDIS",
                          title="AUTH failed",
                          message=str(auth_resp))
                )
                out.score_delta -= 70
                out.forced_status = "UNREACHABLE"
                _close(writer)
                out.sections.append(ProfileSection(
                    key="redis.ping", label="Redis PING",
                    ok=False, summary="AUTH failed", details=details))
                return out

        # PING
        await _send(writer, ["PING"])
        pong = await _read_reply(reader, timeout)
        if pong != b"PONG" and pong != "PONG":
            out.issues.append(
                Issue(severity="CRITICAL", category="REDIS",
                      title="PING did not return PONG",
                      message=f"got: {pong!r}")
            )
            out.score_delta -= 60
            ok = False
        else:
            summary_parts.append("PING=PONG")

        # INFO (server, clients, memory)
        await _send(writer, ["INFO"])
        info_raw = await _read_reply(reader, timeout)
        if isinstance(info_raw, (bytes, bytearray)):
            info_text = info_raw.decode("utf-8", errors="replace")
        else:
            info_text = str(info_raw or "")
        info = _parse_info(info_text)

        if info:
            details["redis_version"] = info.get("redis_version")
            details["role"] = info.get("role")
            details["uptime_in_seconds"] = info.get("uptime_in_seconds")
            details["connected_clients"] = info.get("connected_clients")
            details["used_memory_human"] = info.get("used_memory_human")
            details["used_memory_peak_human"] = info.get("used_memory_peak_human")
            details["keyspace_hits"] = info.get("keyspace_hits")
            details["keyspace_misses"] = info.get("keyspace_misses")
            details["rejected_connections"] = info.get("rejected_connections")

            if info.get("role"):
                summary_parts.append(f"role={info['role']}")
            if info.get("connected_clients"):
                summary_parts.append(f"clients={info['connected_clients']}")
            if info.get("used_memory_human"):
                summary_parts.append(f"mem={info['used_memory_human']}")

            # Thresholds
            if max_clients is not None and info.get("connected_clients"):
                try:
                    cc = int(info["connected_clients"])
                    if cc > max_clients:
                        out.issues.append(
                            Issue(severity="WARNING", category="REDIS",
                                  title="High connected_clients",
                                  message=f"{cc} > {max_clients}")
                        )
                        out.score_delta -= 15
                        ok = False
                except (TypeError, ValueError):
                    pass

            if max_mem_mb is not None and info.get("used_memory"):
                try:
                    used_bytes = int(info["used_memory"])
                    used_mb = used_bytes // (1024 * 1024)
                    if used_mb > max_mem_mb:
                        out.issues.append(
                            Issue(severity="WARNING", category="REDIS",
                                  title="High used_memory",
                                  message=f"{used_mb}MB > {max_mem_mb}MB")
                        )
                        out.score_delta -= 15
                        ok = False
                except (TypeError, ValueError):
                    pass

            try:
                rej = int(info.get("rejected_connections", 0))
                if rej > 0:
                    out.issues.append(
                        Issue(severity="WARNING", category="REDIS",
                              title=f"{rej} rejected connections",
                              message="maxclients limit hit historically")
                    )
                    out.score_delta -= 5
            except (TypeError, ValueError):
                pass

        # QUIT
        try:
            await _send(writer, ["QUIT"])
        except Exception:  # noqa: BLE001
            pass
    finally:
        _close(writer)

    summary = " · ".join(summary_parts) if summary_parts else "OK"
    out.sections.append(ProfileSection(
        key="redis.ping", label="Redis PING + INFO",
        ok=ok, summary=summary, details=details))
    return out


# ---------- RESP protocol helpers ----------

async def _send(writer: asyncio.StreamWriter, args: list[str]) -> None:
    """Encode RESP-2 array of bulk strings."""
    parts = [f"*{len(args)}\r\n".encode()]
    for a in args:
        b = a.encode("utf-8")
        parts.append(f"${len(b)}\r\n".encode())
        parts.append(b)
        parts.append(b"\r\n")
    writer.write(b"".join(parts))
    await writer.drain()


async def _read_reply(reader: asyncio.StreamReader, timeout: float):
    return await asyncio.wait_for(_read_one(reader), timeout=timeout)


async def _read_one(reader: asyncio.StreamReader):
    line = await reader.readline()
    if not line:
        raise ConnectionError("Connection closed by Redis")
    prefix = line[:1]
    rest = line[1:].rstrip(b"\r\n")
    if prefix == b"+":
        return rest.decode("utf-8", errors="replace")
    if prefix == b"-":
        return f"ERROR: {rest.decode('utf-8', errors='replace')}"
    if prefix == b":":
        try:
            return int(rest)
        except ValueError:
            return rest
    if prefix == b"$":
        n = int(rest)
        if n < 0:
            return None
        buf = await reader.readexactly(n)
        await reader.readexactly(2)  # \r\n
        return buf
    if prefix == b"*":
        n = int(rest)
        if n < 0:
            return None
        return [await _read_one(reader) for _ in range(n)]
    return line


def _is_ok(reply) -> bool:
    if reply == "OK" or reply == b"OK":
        return True
    return False


def _close(writer: asyncio.StreamWriter) -> None:
    try:
        writer.close()
    except Exception:  # noqa: BLE001
        pass


def _parse_info(text: str) -> dict[str, str]:
    out: dict[str, str] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        out[k.strip()] = v.strip()
    return out
