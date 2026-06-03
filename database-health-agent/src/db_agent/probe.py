"""Database probe — connect tới DB lấy version/edition/dbname/topology hint
để fill form CMDB. Khác `/check` (cluster-wide health), probe chạy nhanh trên
1 node duy nhất với credential read-only.

Mục đích: phục vụ button "Lấy cấu hình tự động" trên form khai báo Database CI.
"""

from __future__ import annotations

import re

import structlog
from pydantic import BaseModel

from .connectors.base import DBConnectError
from .connectors.factory import get_connector
from .models.input import DatabaseNodeInput, DBCredentials, DBType

log = structlog.get_logger(__name__)


class DatabaseProbeInput(BaseModel):
    """Input cho /probe — 1 node duy nhất + credential."""

    db_type: DBType
    host: str
    port: int | None = None
    database: str | None = None       # Optional — fallback theo default per engine
    username: str
    password: str
    # Oracle-specific (chỉ dùng khi db_type=oracle)
    service_name: str | None = None
    sid: str | None = None


class DatabaseProbeResult(BaseModel):
    """Field optional — DB có thể fail từng query (vd thiếu quyền v$instance)."""

    engine: str | None = None              # "POSTGRESQL" / "MYSQL" / "MARIADB" / "ORACLE"
    engine_version: str | None = None      # "16.13" / "8.0.35" / "19.3.0"
    edition: str | None = None             # "Community Server" / "Enterprise Edition"
    db_name: str | None = None             # Tên DB hiện tại
    instance_name: str | None = None       # Oracle SID / MySQL @@hostname
    topology_hint: str | None = None       # gợi ý topology dựa replication state
    cluster_role: str | None = None        # primary / replica / standalone
    db_full_version: str | None = None     # banner đầy đủ
    warnings: list[str] = []


# ---------- Engine-specific probes ----------


async def _probe_postgres(conn) -> dict:
    """PostgreSQL probe — version, edition (community/enterprise), db, replication role."""
    out: dict = {}
    full = await conn.safe_fetchval("SELECT version()")
    if full:
        out["full_version"] = str(full)
        # "PostgreSQL 16.13 (Ubuntu 16.13-1.pgdg22.04+1) on x86_64..."
        m = re.match(r"PostgreSQL\s+(\S+)", str(full))
        if m:
            out["engine_version"] = m.group(1).rstrip(",")
    out["db_name"] = await conn.safe_fetchval("SELECT current_database()")
    out["edition"] = "Community"
    # Replication state — pg_is_in_recovery() trả TRUE nếu là replica
    in_recovery = await conn.safe_fetchval("SELECT pg_is_in_recovery()")
    if in_recovery is True:
        out["cluster_role"] = "replica"
        out["topology_hint"] = "pg_streaming_replication"
    elif in_recovery is False:
        # Có replica nào kết nối không?
        rep_count = await conn.safe_fetchval(
            "SELECT count(*) FROM pg_stat_replication", default=0
        )
        if rep_count and int(rep_count) > 0:
            out["cluster_role"] = "primary"
            out["topology_hint"] = "pg_streaming_replication"
        else:
            out["cluster_role"] = "primary"
            out["topology_hint"] = "pg_standalone"
    return out


async def _probe_mysql(conn) -> dict:
    """MySQL/MariaDB probe — version, edition, db, replication role."""
    out: dict = {}
    full = await conn.safe_fetchval("SELECT VERSION()")
    if full:
        out["full_version"] = str(full)
        # "8.0.35" / "10.11.6-MariaDB" / "8.0.35-MySQL Community Server"
        m = re.match(r"([\d.]+)", str(full))
        if m:
            out["engine_version"] = m.group(1)
        low = str(full).lower()
        if "mariadb" in low:
            out["edition"] = "MariaDB"
        elif "community" in low:
            out["edition"] = "Community"
        elif "enterprise" in low or "commercial" in low:
            out["edition"] = "Enterprise"
    out["db_name"] = await conn.safe_fetchval("SELECT DATABASE()")
    out["instance_name"] = await conn.safe_fetchval("SELECT @@hostname")
    # Replication: SHOW SLAVE STATUS không rỗng = replica. SHOW MASTER STATUS có
    # row + có slave connected = master. Pilot chỉ check basic.
    slave_status = await conn.safe_fetch("SHOW SLAVE STATUS")
    if slave_status:
        out["cluster_role"] = "secondary"
        out["topology_hint"] = "mysql_master_slave"
    else:
        # Check Galera (wsrep_cluster_size > 0)
        wsrep = await conn.safe_fetch("SHOW STATUS LIKE 'wsrep_cluster_size'")
        if wsrep:
            row = wsrep[0]
            size = row.get("Value") or row.get("value")
            try:
                if size and int(size) > 1:
                    out["cluster_role"] = "galera_node"
                    out["topology_hint"] = "mariadb_galera"
            except ValueError:
                pass
        if "topology_hint" not in out:
            out["cluster_role"] = "primary"
            out["topology_hint"] = "mysql_standalone"
    return out


async def _probe_oracle(conn) -> dict:
    """Oracle probe — banner, edition, instance, dataguard role."""
    out: dict = {}
    rows = await conn.safe_fetch("SELECT BANNER FROM v$version WHERE ROWNUM = 1")
    if rows:
        banner = str(rows[0].get("BANNER") or rows[0].get("banner") or "")
        out["full_version"] = banner
        # "Oracle Database 19c Enterprise Edition Release 19.0.0.0.0 - Production"
        m = re.search(r"Release\s+([\d.]+)", banner)
        if m:
            out["engine_version"] = m.group(1)
        low = banner.lower()
        if "enterprise" in low:
            out["edition"] = "Enterprise"
        elif "standard" in low:
            out["edition"] = "Standard"
        elif "express" in low or "xe" in low:
            out["edition"] = "Express"
    inst = await conn.safe_fetch(
        "SELECT instance_name, host_name FROM v$instance"
    )
    if inst:
        row = inst[0]
        out["instance_name"] = row.get("INSTANCE_NAME") or row.get("instance_name")
    db_rows = await conn.safe_fetch(
        "SELECT name, database_role FROM v$database"
    )
    if db_rows:
        row = db_rows[0]
        out["db_name"] = row.get("NAME") or row.get("name")
        role = (row.get("DATABASE_ROLE") or row.get("database_role") or "").upper()
        if role == "PRIMARY":
            out["cluster_role"] = "dg_primary"
            out["topology_hint"] = "oracle_dataguard"
        elif "STANDBY" in role:
            out["cluster_role"] = "dg_physical_standby"
            out["topology_hint"] = "oracle_dataguard"
        else:
            out["cluster_role"] = "primary"
            out["topology_hint"] = "oracle_standalone"
    return out


_PROBE_HANDLERS = {
    DBType.POSTGRESQL: _probe_postgres,
    DBType.MYSQL: _probe_mysql,
    DBType.MARIADB: _probe_mysql,
    DBType.ORACLE: _probe_oracle,
}

_ENGINE_LABEL = {
    DBType.POSTGRESQL: "POSTGRESQL",
    DBType.MYSQL: "MYSQL",
    DBType.MARIADB: "MARIADB",
    DBType.ORACLE: "ORACLE",
}


async def probe_database(req: DatabaseProbeInput) -> DatabaseProbeResult:
    """Connect tới DB → chạy probe queries → trả về DatabaseProbeResult.

    Raise DBConnectError nếu không kết nối được — caller (HTTP layer) map sang
    502/422 phù hợp.
    """
    result = DatabaseProbeResult(engine=_ENGINE_LABEL.get(req.db_type))

    node = DatabaseNodeInput(
        host=req.host,
        port=req.port,
        database=req.database,
        service_name=req.service_name,
        sid=req.sid,
    )
    creds = DBCredentials(username=req.username, password=req.password)
    connector = get_connector(req.db_type, node, creds, connect_timeout=8, query_timeout=10)

    handler = _PROBE_HANDLERS.get(req.db_type)
    if handler is None:
        result.warnings.append(f"db_type {req.db_type.value} chưa support")
        return result

    async with connector as conn:
        data = await handler(conn)

    # Map về result
    result.engine_version = data.get("engine_version")
    result.edition = data.get("edition")
    result.db_name = data.get("db_name")
    result.instance_name = data.get("instance_name")
    result.topology_hint = data.get("topology_hint")
    result.cluster_role = data.get("cluster_role")
    result.db_full_version = data.get("full_version")

    log.info(
        "db_probe_done",
        host=req.host,
        db_type=req.db_type.value,
        version=result.engine_version,
        edition=result.edition,
        db=result.db_name,
        topology=result.topology_hint,
    )
    return result


__all__ = ["DatabaseProbeInput", "DatabaseProbeResult", "probe_database", "DBConnectError"]
