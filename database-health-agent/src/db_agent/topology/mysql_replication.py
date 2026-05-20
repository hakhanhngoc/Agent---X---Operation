"""MySQL / MariaDB Master-Slave & Group Replication analyzer."""

from __future__ import annotations

from ..models.metrics import DBCurrentMetrics
from ..models.topology_models import (
    MySQLReplicaDetail,
    MySQLReplicationAnalysis,
    ReplicationPair,
)


def analyze_mysql_replication(
    node_metrics: dict[str, DBCurrentMetrics],
    lag_warning_sec: float = 60.0,
    lag_critical_sec: float = 300.0,
) -> tuple[MySQLReplicationAnalysis, list[ReplicationPair], list[ReplicationPair]]:
    master_host: str | None = None
    replicas: list[MySQLReplicaDetail] = []

    gr_members = None
    primary_member = None
    gtid_mode = None
    semisync_master = False
    semisync_slave = False
    topology_kind = "master_slave"

    for host, m in node_metrics.items():
        # Detect master: có replica_hosts hoặc master_status
        if m.topology_raw.get("master_status") and not m.topology_raw.get("replica_status"):
            master_host = host
        # Build replica detail
        rs = m.topology_raw.get("replica_status")
        if rs:
            io_run = (rs.get("Slave_IO_Running") or rs.get("Replica_IO_Running") or "").lower() == "yes"
            sql_run = (rs.get("Slave_SQL_Running") or rs.get("Replica_SQL_Running") or "").lower() == "yes"
            sbm = rs.get("Seconds_Behind_Master") or rs.get("Seconds_Behind_Source")
            relay_log_kb = rs.get("Relay_Log_Space")
            replicas.append(
                MySQLReplicaDetail(
                    host=host,
                    io_running=io_run,
                    sql_running=sql_run,
                    seconds_behind_source=_to_float(sbm),
                    last_io_error=rs.get("Last_IO_Error") or None,
                    last_sql_error=rs.get("Last_SQL_Error") or None,
                    relay_log_space_mb=(
                        round(int(relay_log_kb) / 1024 / 1024, 2)
                        if relay_log_kb else None
                    ),
                    executed_gtid_set=rs.get("Executed_Gtid_Set"),
                    retrieved_gtid_set=rs.get("Retrieved_Gtid_Set"),
                )
            )

        # GR
        gr_rows = m.topology_raw.get("gr_members")
        if gr_rows:
            topology_kind = "group_replication"
            gr_members = gr_rows
            for r in gr_rows:
                if "PRIMARY" in (r.get("MEMBER_ROLE") or "").upper():
                    primary_member = r.get("MEMBER_HOST")

        # GTID
        if not gtid_mode and m.topology_raw.get("gtid_mode"):
            gtid_mode = m.topology_raw["gtid_mode"]

        # Semisync
        ss = m.topology_raw.get("semisync_vars") or {}
        for name, val in ss.items():
            if "master_enabled" in name and str(val).upper() == "ON":
                semisync_master = True
            if "slave_enabled" in name and str(val).upper() == "ON":
                semisync_slave = True

    # Pairs
    broken: list[ReplicationPair] = []
    lagging: list[ReplicationPair] = []
    for r in replicas:
        src = master_host or "unknown_master"
        if not r.io_running or not r.sql_running:
            broken.append(
                ReplicationPair(
                    source_host=src,
                    target_host=r.host,
                    lag_seconds=r.seconds_behind_source,
                    status="BROKEN",
                    error_message=r.last_sql_error or r.last_io_error,
                )
            )
        elif (r.seconds_behind_source or 0) >= lag_critical_sec:
            lagging.append(
                ReplicationPair(
                    source_host=src,
                    target_host=r.host,
                    lag_seconds=r.seconds_behind_source,
                    status="LAG_CRITICAL",
                )
            )
        elif (r.seconds_behind_source or 0) >= lag_warning_sec:
            lagging.append(
                ReplicationPair(
                    source_host=src,
                    target_host=r.host,
                    lag_seconds=r.seconds_behind_source,
                    status="LAG_WARNING",
                )
            )

    analysis = MySQLReplicationAnalysis(
        topology_type=topology_kind,
        master_host=master_host,
        replica_details=replicas,
        group_replication_status=("ACTIVE" if gr_members else None),
        group_members=gr_members,
        primary_member=primary_member,
        gtid_mode=gtid_mode,
        semisync_master_enabled=semisync_master,
        semisync_slave_enabled=semisync_slave,
    )
    return analysis, broken, lagging


def _to_float(v) -> float | None:
    try:
        return float(v) if v is not None else None
    except (TypeError, ValueError):
        return None
