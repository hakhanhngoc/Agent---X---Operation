"""POSTGRES_PING — connect + SELECT 1 + pg_stat tổng quan qua asyncpg.

Config:
  - user (default "postgres")
  - password (optional)
  - database (default "postgres")
  - sslmode (default "disable"; có thể "prefer", "require")
  - max_connections_warn_pct (default 80) — % current/max_connections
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
                  message="POSTGRES_PING cần host + port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    user = _conf_str(cfg, "user", "postgres") or "postgres"
    password = _conf_str(cfg, "password")
    database = _conf_str(cfg, "database", "postgres") or "postgres"
    sslmode = _conf_str(cfg, "sslmode", "disable") or "disable"
    warn_pct = _conf_int(cfg, "max_connections_warn_pct", 80) or 80
    timeout = float(ctx.timeout_seconds or 10)

    # TCP probe
    out.tcp_probe = await tcp_open(host, port, timeout)
    if not out.tcp_probe.open:
        out.issues.append(
            Issue(severity="CRITICAL", category="POSTGRES",
                  title="Postgres port closed",
                  message=f"{host}:{port}: {out.tcp_probe.error}")
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="postgres.ping", label="Postgres ping",
            ok=False, summary=f"port closed · {out.tcp_probe.error}", details={}))
        return out

    try:
        import asyncpg  # type: ignore
    except ImportError:
        out.issues.append(
            Issue(severity="CRITICAL", category="POSTGRES",
                  title="asyncpg not installed",
                  message="pip install asyncpg")
        )
        out.score_delta -= 100
        out.forced_status = "UNREACHABLE"
        return out

    details: dict = {
        "host": host, "port": port, "user": user, "database": database,
        "sslmode": sslmode,
    }
    ok = True
    summary_parts: list[str] = []

    conn = None
    try:
        conn = await asyncio.wait_for(
            asyncpg.connect(
                host=host, port=port, user=user, password=password,
                database=database, ssl=sslmode if sslmode != "disable" else False,
                timeout=timeout,
            ),
            timeout=timeout,
        )
    except asyncio.TimeoutError:
        out.issues.append(
            Issue(severity="CRITICAL", category="POSTGRES",
                  title="Connect timeout", message=f"{host}:{port}")
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="postgres.ping", label="Postgres ping",
            ok=False, summary="connect timeout", details=details))
        return out
    except Exception as e:  # noqa: BLE001
        out.issues.append(
            Issue(severity="CRITICAL", category="POSTGRES",
                  title="Cannot connect / authenticate",
                  message=f"{type(e).__name__}: {e}")
        )
        out.score_delta -= 80
        out.forced_status = "UNREACHABLE"
        out.sections.append(ProfileSection(
            key="postgres.ping", label="Postgres ping",
            ok=False, summary=f"{type(e).__name__}", details=details))
        return out

    try:
        # SELECT 1
        val = await conn.fetchval("SELECT 1")
        if val == 1:
            summary_parts.append("SELECT 1=OK")
        else:
            out.issues.append(
                Issue(severity="CRITICAL", category="POSTGRES",
                      title="SELECT 1 returned unexpected",
                      message=str(val))
            )
            ok = False
            out.score_delta -= 50

        # Version
        try:
            ver = await conn.fetchval("SHOW server_version")
            if ver:
                details["server_version"] = ver
        except Exception:  # noqa: BLE001
            pass

        # Replica or primary?
        try:
            in_rec = await conn.fetchval("SELECT pg_is_in_recovery()")
            details["in_recovery"] = bool(in_rec)
            details["role"] = "replica" if in_rec else "primary"
            summary_parts.append(f"role={details['role']}")
        except Exception:  # noqa: BLE001
            pass

        # Replica lag (nếu in_recovery)
        if details.get("in_recovery"):
            try:
                lag = await conn.fetchval(
                    "SELECT EXTRACT(EPOCH FROM (now() - pg_last_xact_replay_timestamp()))"
                )
                if lag is not None:
                    details["replication_lag_seconds"] = float(lag)
                    if float(lag) > 60:
                        out.issues.append(
                            Issue(severity="WARNING", category="POSTGRES",
                                  title="Replication lag high",
                                  message=f"{lag:.1f}s")
                        )
                        out.score_delta -= 10
                        ok = False
            except Exception:  # noqa: BLE001
                pass

        # Connection count vs max
        try:
            row = await conn.fetchrow(
                "SELECT (SELECT count(*) FROM pg_stat_activity) AS cur, "
                "current_setting('max_connections')::int AS max"
            )
            if row:
                cur = int(row["cur"])
                mx = int(row["max"])
                details["pg_stat_activity_count"] = cur
                details["max_connections"] = mx
                pct = int(cur * 100 / mx) if mx > 0 else 0
                details["connection_usage_pct"] = pct
                summary_parts.append(f"conn={cur}/{mx}")
                if pct >= warn_pct:
                    out.issues.append(
                        Issue(severity="WARNING", category="POSTGRES",
                              title="High connection usage",
                              message=f"{cur}/{mx} = {pct}% (warn {warn_pct}%)")
                    )
                    out.score_delta -= 10
                    ok = False
        except Exception:  # noqa: BLE001
            pass

        # Database size
        try:
            sz = await conn.fetchval(
                "SELECT pg_size_pretty(pg_database_size(current_database()))"
            )
            if sz:
                details["database_size"] = sz
        except Exception:  # noqa: BLE001
            pass

    except Exception as e:  # noqa: BLE001
        out.issues.append(
            Issue(severity="CRITICAL", category="POSTGRES",
                  title="Query failed",
                  message=f"{type(e).__name__}: {e}")
        )
        out.score_delta -= 50
        ok = False
    finally:
        try:
            await conn.close()
        except Exception:  # noqa: BLE001
            pass

    out.sections.append(ProfileSection(
        key="postgres.ping", label="Postgres ping",
        ok=ok,
        summary=" · ".join(summary_parts) if summary_parts else "OK",
        details=details,
    ))
    return out
