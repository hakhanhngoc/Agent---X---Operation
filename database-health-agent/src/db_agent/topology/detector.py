"""Topology + role detection.

Logic:
- Nếu user truyền topology rõ → respect.
- UNKNOWN → infer từ topology_raw của các nodes:
  - PG: có pg_stat_replication không rỗng + bất kỳ replica → STREAMING
  - MySQL/MariaDB: có wsrep → GALERA; có gr_members → GROUP_REPL;
    có replica_status → MASTER_SLAVE; còn lại → STANDALONE
  - Oracle: stub
"""

from __future__ import annotations

from ..models.input import DBType, NodeRole, TopologyType
from ..models.metrics import DBCurrentMetrics


def detect_node_role(
    db_type: DBType, m: DBCurrentMetrics, input_role: NodeRole
) -> str:
    """Trả về role string đã detect (so với input_role để check mismatch)."""
    if db_type == DBType.POSTGRESQL:
        is_in_recovery = m.topology_raw.get("is_in_recovery")
        wal_recv = m.topology_raw.get("wal_receiver")
        repl_rows = m.topology_raw.get("pg_stat_replication") or []
        if is_in_recovery:
            # async hay sync? lấy từ wal_receiver chưa có, fallback "pg_replica"
            return "pg_replica"
        if repl_rows:
            return "pg_primary"
        return "pg_standalone"

    if db_type in (DBType.MYSQL, DBType.MARIADB):
        wsrep = m.topology_raw.get("wsrep") or {}
        if wsrep:
            return "galera_node"
        gr = m.topology_raw.get("gr_members") or []
        if gr:
            # Tìm role của chính node trong members
            host = m.node_host
            for member in gr:
                if member.get("MEMBER_HOST") == host or host in str(member.get("MEMBER_HOST", "")):
                    role = member.get("MEMBER_ROLE", "")
                    state = member.get("MEMBER_STATE", "")
                    if "PRIMARY" in role.upper():
                        return "group_repl_primary"
                    if state == "ONLINE":
                        return "group_repl_secondary"
            return "group_repl_secondary"
        replica_status = m.topology_raw.get("replica_status")
        if replica_status:
            is_mariadb = m.topology_raw.get("is_mariadb")
            return "mariadb_slave" if is_mariadb else "mysql_slave"
        replica_hosts = m.topology_raw.get("replica_hosts") or []
        if replica_hosts:
            is_mariadb = m.topology_raw.get("is_mariadb")
            return "mariadb_master" if is_mariadb else "mysql_master"
        return "mariadb_standalone" if m.topology_raw.get("is_mariadb") else "mysql_standalone"

    return "unknown"


def detect_topology(
    db_type: DBType,
    input_topology: TopologyType,
    node_metrics: dict[str, DBCurrentMetrics],
) -> TopologyType:
    """Infer topology nếu input là UNKNOWN.

    Quy ước:
    - 1 node + không có replication info → STANDALONE
    - Có replication → tuỳ DB type
    """
    if input_topology != TopologyType.UNKNOWN:
        return input_topology

    if not node_metrics:
        return TopologyType.UNKNOWN

    if db_type == DBType.POSTGRESQL:
        # Patroni: cần REST API check, pilot không có → bỏ qua
        any_replica = any(
            m.topology_raw.get("is_in_recovery") for m in node_metrics.values()
        )
        any_primary_with_replicas = any(
            (m.topology_raw.get("pg_stat_replication") or [])
            for m in node_metrics.values()
        )
        if any_replica or any_primary_with_replicas:
            return TopologyType.PG_STREAMING
        if len(node_metrics) == 1:
            return TopologyType.PG_STANDALONE
        return TopologyType.PG_STANDALONE  # fallback

    if db_type in (DBType.MYSQL, DBType.MARIADB):
        is_mariadb = any(
            (m.db_version or "").lower().find("mariadb") >= 0
            for m in node_metrics.values()
        ) or db_type == DBType.MARIADB

        any_wsrep = any(m.topology_raw.get("wsrep") for m in node_metrics.values())
        if any_wsrep:
            return TopologyType.MARIADB_GALERA

        any_gr = any(m.topology_raw.get("gr_members") for m in node_metrics.values())
        if any_gr:
            return TopologyType.MYSQL_GROUP_REPL

        any_slave = any(
            m.topology_raw.get("replica_status") for m in node_metrics.values()
        )
        if any_slave:
            return (
                TopologyType.MARIADB_MASTER_SLAVE
                if is_mariadb
                else TopologyType.MYSQL_MASTER_SLAVE
            )

        return (
            TopologyType.MARIADB_STANDALONE if is_mariadb else TopologyType.MYSQL_STANDALONE
        )

    if db_type == DBType.ORACLE:
        return TopologyType.ORACLE_STANDALONE

    return TopologyType.UNKNOWN
