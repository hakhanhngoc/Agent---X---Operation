"""TURN_STUN_BIND — gửi STUN Binding Request (RFC 5389) qua UDP.

Kiểm tra coturn / STUN server: server alive nếu trả Binding Response
chứa XOR-MAPPED-ADDRESS (0x0020) trong vòng timeout.

Format STUN message:
  - Type (2B): 0x0001 = Binding Request
  - Length (2B): 0 (no attrs)
  - Magic Cookie (4B): 0x2112A442
  - Transaction ID (12B): random
  - Attrs: none

Config:
  - protocol (default "udp"): "udp" hoặc "tcp" (TURN cho phép cả 2)
  - probe_port (optional): override port; default ctx.port hoặc 3478
"""

from __future__ import annotations

import asyncio
import os
import secrets
import struct
from typing import Any

from .common import ProbeOutput, _conf_int, _conf_str
from ..models import Issue, ProfileSection


_MAGIC_COOKIE = 0x2112A442
_BIND_REQUEST = 0x0001
_BIND_SUCCESS = 0x0101
_ATTR_XOR_MAPPED = 0x0020
_ATTR_MAPPED = 0x0001
_ATTR_SOFTWARE = 0x8022


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    host = ctx.host
    cfg = ctx.config or {}
    port = _conf_int(cfg, "probe_port", ctx.port) or ctx.port or 3478
    protocol = (_conf_str(cfg, "protocol", "udp") or "udp").lower()

    if not host:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No host configured",
                  message="TURN_STUN_BIND cần host.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    timeout = float(ctx.timeout_seconds or 10)
    # STUN không nên timeout quá lâu — clamp về 5s nếu lớn hơn
    stun_timeout = min(timeout, 5.0)

    txid = secrets.token_bytes(12)
    msg = struct.pack(">HHI", _BIND_REQUEST, 0, _MAGIC_COOKIE) + txid

    details: dict = {"host": host, "port": port, "protocol": protocol}

    if protocol == "tcp":
        result, err = await _stun_tcp(host, port, msg, stun_timeout)
    else:
        result, err = await _stun_udp(host, port, msg, stun_timeout)

    if err:
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        out.issues.append(
            Issue(severity="CRITICAL", category="STUN",
                  title="STUN Binding failed",
                  message=err)
        )
        out.sections.append(ProfileSection(
            key="stun.bind", label="STUN Binding",
            ok=False, summary=err, details=details))
        return out

    # Parse response
    msg_type, mapped_addr, mapped_port, software = _parse_response(result, txid)
    if msg_type != _BIND_SUCCESS:
        out.score_delta -= 60
        out.issues.append(
            Issue(severity="CRITICAL", category="STUN",
                  title=f"Unexpected STUN msg_type 0x{msg_type:04X}",
                  message="Not a Binding Success")
        )
        out.sections.append(ProfileSection(
            key="stun.bind", label="STUN Binding",
            ok=False, summary=f"msg_type=0x{msg_type:04X}", details=details))
        return out

    details["mapped_address"] = mapped_addr or "—"
    details["mapped_port"] = mapped_port if mapped_port is not None else "—"
    if software:
        details["software"] = software

    if not mapped_addr:
        out.score_delta -= 20
        out.issues.append(
            Issue(severity="WARNING", category="STUN",
                  title="Binding Success but no XOR-MAPPED-ADDRESS",
                  message="Server responds but missing attribute")
        )
        out.sections.append(ProfileSection(
            key="stun.bind", label="STUN Binding",
            ok=False, summary="no mapped address", details=details))
        return out

    summary = f"mapped={mapped_addr}:{mapped_port}"
    if software:
        summary += f" · {software}"
    out.sections.append(ProfileSection(
        key="stun.bind", label="STUN Binding",
        ok=True, summary=summary, details=details))
    return out


async def _stun_udp(host: str, port: int, msg: bytes, timeout: float):
    loop = asyncio.get_running_loop()
    fut: asyncio.Future = loop.create_future()
    transport = None

    class _Proto(asyncio.DatagramProtocol):
        def datagram_received(self, data, addr):  # noqa: D401
            if not fut.done():
                fut.set_result(data)

        def error_received(self, exc):  # noqa: D401
            if not fut.done():
                fut.set_exception(exc)

        def connection_lost(self, exc):  # noqa: D401
            if not fut.done() and exc:
                fut.set_exception(exc)

    try:
        transport, _proto = await asyncio.wait_for(
            loop.create_datagram_endpoint(_Proto, remote_addr=(host, port)),
            timeout=timeout,
        )
        transport.sendto(msg)
        try:
            data = await asyncio.wait_for(fut, timeout=timeout)
            return data, None
        except asyncio.TimeoutError:
            return None, f"UDP timeout after {timeout}s"
    except Exception as e:  # noqa: BLE001
        return None, f"{type(e).__name__}: {e}"
    finally:
        try:
            if transport:
                transport.close()
        except Exception:  # noqa: BLE001
            pass


async def _stun_tcp(host: str, port: int, msg: bytes, timeout: float):
    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(host=host, port=port), timeout=timeout
        )
    except Exception as e:  # noqa: BLE001
        return None, f"TCP connect: {type(e).__name__}: {e}"

    try:
        writer.write(msg)
        await writer.drain()
        # Đọc header 20B
        header = await asyncio.wait_for(reader.readexactly(20), timeout=timeout)
        if len(header) < 20:
            return None, "Short STUN header"
        length = struct.unpack(">H", header[2:4])[0]
        body = b""
        if length:
            body = await asyncio.wait_for(reader.readexactly(length), timeout=timeout)
        return header + body, None
    except asyncio.TimeoutError:
        return None, f"TCP timeout after {timeout}s"
    except Exception as e:  # noqa: BLE001
        return None, f"TCP read: {type(e).__name__}: {e}"
    finally:
        try:
            writer.close()
            await writer.wait_closed()
        except Exception:  # noqa: BLE001
            pass


def _parse_response(data: bytes, expected_txid: bytes):
    """Return (msg_type, mapped_addr_str, mapped_port, software) or zeros if invalid."""
    if not data or len(data) < 20:
        return 0, None, None, None
    msg_type, length, cookie = struct.unpack(">HHI", data[:8])
    txid = data[8:20]
    if cookie != _MAGIC_COOKIE or txid != expected_txid:
        return 0, None, None, None

    mapped_addr = None
    mapped_port = None
    software = None
    pos = 20
    end = 20 + length
    while pos + 4 <= len(data) and pos < end:
        atype, alen = struct.unpack(">HH", data[pos:pos + 4])
        pos += 4
        aval = data[pos:pos + alen]
        pos += alen
        # padding to 4-byte boundary
        pad = (4 - (alen % 4)) % 4
        pos += pad

        if atype == _ATTR_XOR_MAPPED and len(aval) >= 8:
            family = aval[1]
            xport = struct.unpack(">H", aval[2:4])[0] ^ (_MAGIC_COOKIE >> 16)
            if family == 0x01:  # IPv4
                xaddr_bytes = bytes(b ^ c for b, c in zip(aval[4:8], struct.pack(">I", _MAGIC_COOKIE)))
                mapped_addr = ".".join(str(b) for b in xaddr_bytes)
                mapped_port = xport
            elif family == 0x02 and len(aval) >= 20:  # IPv6
                mc_bytes = struct.pack(">I", _MAGIC_COOKIE) + expected_txid
                xaddr_bytes = bytes(b ^ c for b, c in zip(aval[4:20], mc_bytes))
                mapped_addr = ":".join(
                    f"{xaddr_bytes[i] * 256 + xaddr_bytes[i + 1]:x}"
                    for i in range(0, 16, 2)
                )
                mapped_port = xport
        elif atype == _ATTR_MAPPED and mapped_addr is None and len(aval) >= 8:
            family = aval[1]
            if family == 0x01:
                mport = struct.unpack(">H", aval[2:4])[0]
                mapped_addr = ".".join(str(b) for b in aval[4:8])
                mapped_port = mport
        elif atype == _ATTR_SOFTWARE:
            try:
                software = aval.decode("utf-8", errors="replace").strip("\x00 ")
            except Exception:  # noqa: BLE001
                pass

    return msg_type, mapped_addr, mapped_port, software
