"""MYSQL_PING — connect + SELECT 1 + SHOW GLOBAL STATUS qua aiomysql.

Áp dụng cho cả MySQL và MariaDB (protocol tương thích).

Config:
  - user (default "root")
  - password (optional)
  - database (default None — không SELECT DATABASE)
  - max_connections_warn_pct (default 80)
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
                  message="MYSQL_PING cần host + port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    user = _conf_str(cfg, "user", "root") or "root"
    password = _conf_str(cfg, "password") or ""
    database = _conf_str(cfg, "database")
    warn_pct = _conf_int(cfg, "max_connections_warn_pct", 80) or 80
    timeout = float(ctx.timeout_seconds or 10)

    out.tcp_probe = await tcp_open(host, port, timeout)
    if not out.tcp_probe.open:
        out.issues.append(
            Issue(severity="CRITICAL", category="MYSQL",
                  title="MySQL/MariaDB port closed",
                  message=f"{host}:{port}: {out.tcp_probe.error}")
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="mysql.ping", label="MySQL/MariaDB ping",
            ok=False, summary=f"port closed · {out.tcp_probe.error}", details={}))
        return out

    try:
        import aiomysql  # type: ignore
    except ImportError:
        out.issues.append(
            Issue(severity="CRITICAL", category="MYSQL",
                  title="aiomysql not installed",
                  message="pip install aiomysql")
        )
        out.score_delta -= 100
        out.forced_status = "UNREACHABLE"
        return out

    details: dict = {"host": host, "port": port, "user": user}
    if database:
        details["database"] = database
    ok = True
    summary_parts: list[str] = []

    conn = None
    try:
        connect_kwargs = dict(
            host=host, port=port, user=user, password=password,
            connect_timeout=timeout, autocommit=True,
        )
        if database:
            connect_kwargs["db"] = database
        conn = await asyncio.wait_for(
            aiomysql.connect(**connect_kwargs), timeout=timeout
        )
    except asyncio.TimeoutError:
        out.issues.append(
            Issue(severity="CRITICAL", category="MYSQL",
                  title="Connect timeout", message=f"{host}:{port}")
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="mysql.ping", label="MySQL/MariaDB ping",
            ok=False, summary="connect timeout", details=details))
        return out
    except Exception as e:  # noqa: BLE001
        out.issues.append(
            Issue(severity="CRITICAL", category="MYSQL",
                  title="Cannot connect / authenticate",
                  message=f"{type(e).__name__}: {e}")
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="mysql.ping", label="MySQL/MariaDB ping",
            ok=False, summary=f"{type(e).__name__}", details=details))
        return out

    try:
        async with conn.cursor() as cur:
            await cur.execute("SELECT 1")
            row = await cur.fetchone()
            if row and row[0] == 1:
                summary_parts.append("SELECT 1=OK")
            else:
                out.issues.append(
                    Issue(severity="CRITICAL", category="MYSQL",
                          title="SELECT 1 unexpected",
                          message=str(row))
                )
                ok = False
                out.score_delta -= 50

            # Version
            try:
                await cur.execute("SELECT VERSION()")
                v = await cur.fetchone()
                if v and v[0]:
                    details["server_version"] = str(v[0])
            except Exception:  # noqa: BLE001
                pass

            # Threads / uptime / slow queries
            status: dict[str, str] = {}
            try:
                await cur.execute(
                    "SHOW GLOBAL STATUS WHERE Variable_name IN "
                    "('Threads_connected','Threads_running','Uptime',"
                    "'Slow_queries','Aborted_connects','Max_used_connections')"
                )
                for r in await cur.fetchall():
                    status[str(r[0])] = str(r[1])
            except Exception:  # noqa: BLE001
                pass

            mx = None
            try:
                await cur.execute("SHOW VARIABLES LIKE 'max_connections'")
                r = await cur.fetchone()
                if r:
                    mx = int(r[1])
            except Exception:  # noqa: BLE001
                pass

            tc = _to_int(status.get("Threads_connected"))
            tr = _to_int(status.get("Threads_running"))
            up = _to_int(status.get("Uptime"))
            sq = _to_int(status.get("Slow_queries"))
            ab = _to_int(status.get("Aborted_connects"))

            if tc is not None:
                details["threads_connected"] = tc
            if tr is not None:
                details["threads_running"] = tr
            if up is not None:
                details["uptime_seconds"] = up
            if sq is not None:
                details["slow_queries"] = sq
            if ab is not None:
                details["aborted_connects"] = ab
            if mx is not None:
                details["max_connections"] = mx

            if tc is not None and mx:
                pct = int(tc * 100 / mx)
                details["connection_usage_pct"] = pct
                summary_parts.append(f"conn={tc}/{mx}")
                if pct >= warn_pct:
                    out.issues.append(
                        Issue(severity="WARNING", category="MYSQL",
                              title="High connection usage",
                              message=f"{tc}/{mx} = {pct}% (warn {warn_pct}%)")
                    )
                    out.score_delta -= 10
                    ok = False

            if up is not None:
                summary_parts.append(f"up={up}s")

    except Exception as e:  # noqa: BLE001
        out.issues.append(
            Issue(severity="CRITICAL", category="MYSQL",
                  title="Query failed",
                  message=f"{type(e).__name__}: {e}")
        )
        out.score_delta -= 50
        ok = False
    finally:
        try:
            conn.close()
        except Exception:  # noqa: BLE001
            pass

    out.sections.append(ProfileSection(
        key="mysql.ping", label="MySQL/MariaDB ping",
        ok=ok,
        summary=" · ".join(summary_parts) if summary_parts else "OK",
        details=details,
    ))
    return out


def _to_int(v) -> int | None:
    if v is None:
        return None
    try:
        return int(v)
    except (TypeError, ValueError):
        return None
