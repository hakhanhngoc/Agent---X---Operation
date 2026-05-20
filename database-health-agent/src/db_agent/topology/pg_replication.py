"""PostgreSQL Streaming Replication analyzer.

Input: dict node_host → DBCurrentMetrics (đã collect xong)
Output: PGReplicationAnalysis + danh sách ReplicationPair (broken/lagging)
"""

from __future__ import annotations

from ..models.metrics import DBCurrentMetrics
from ..models.topology_models import (
    PGReplicationAnalysis,
    PGReplicaDetail,
    PGReplicationSlot,
    ReplicationPair,
)


def analyze_pg_replication(
    node_metrics: dict[str, DBCurrentMetrics],
    lag_warning_sec: float = 60.0,
    lag_critical_sec: float = 300.0,
    inactive_slot_warning_gb: float = 10.0,
) -> tuple[PGReplicationAnalysis, list[ReplicationPair], list[ReplicationPair]]:
    """Trả (analysis, broken_pairs, lagging_pairs)."""
    primary_host = None
    replicas: list[PGReplicaDetail] = []
    slots: list[PGReplicationSlot] = []
    wal_sender_count = 0
    inactive_slots = 0

    # Tìm primary và build PGReplicaDetail từ pg_stat_replication
    for host, m in node_metrics.items():
        if not m.topology_raw.get("is_in_recovery"):
            repl_rows = m.topology_raw.get("pg_stat_replication") or []
            if repl_rows:
                primary_host = host
                wal_sender_count = len(repl_rows)
                for r in repl_rows:
                    replicas.append(
                        PGReplicaDetail(
                            host=str(r.get("client_addr") or "unknown"),
                            application_name=r.get("application_name"),
                            sync_state=r.get("sync_state") or "async",
                            replay_lag_bytes=_to_int(r.get("replay_lag_bytes")),
                            replay_lag_seconds=_to_float(r.get("replay_lag_seconds")),
                            write_lag_seconds=_to_float(r.get("write_lag_seconds")),
                            flush_lag_seconds=_to_float(r.get("flush_lag_seconds")),
                            state=r.get("state") or "unknown",
                        )
                    )

        # Replication slots — có thể có trên primary
        for s in m.topology_raw.get("pg_replication_slots") or []:
            wal_bytes = _to_int(s.get("wal_retained_bytes")) or 0
            slot = PGReplicationSlot(
                slot_name=s.get("slot_name") or "?",
                slot_type=s.get("slot_type") or "physical",
                active=bool(s.get("active")),
                wal_retained_bytes=wal_bytes,
                lag_bytes=_to_int(s.get("lag_bytes")),
            )
            slots.append(slot)
            if not slot.active:
                inactive_slots += 1

    # Build replication pairs (broken / lagging)
    broken: list[ReplicationPair] = []
    lagging: list[ReplicationPair] = []
    if primary_host:
        for r in replicas:
            lag = r.replay_lag_seconds or 0.0
            if r.state and r.state.lower() not in ("streaming", "catchup"):
                broken.append(
                    ReplicationPair(
                        source_host=primary_host,
                        target_host=r.host,
                        lag_seconds=lag,
                        status="BROKEN",
                        error_message=f"State={r.state}",
                    )
                )
            elif lag >= lag_critical_sec:
                lagging.append(
                    ReplicationPair(
                        source_host=primary_host,
                        target_host=r.host,
                        lag_seconds=lag,
                        status="LAG_CRITICAL",
                    )
                )
            elif lag >= lag_warning_sec:
                lagging.append(
                    ReplicationPair(
                        source_host=primary_host,
                        target_host=r.host,
                        lag_seconds=lag,
                        status="LAG_WARNING",
                    )
                )

    # Cũng add các node replica có lag từ pg_last_xact_replay_timestamp
    for host, m in node_metrics.items():
        if m.topology_raw.get("is_in_recovery") and m.replication.lag_seconds is not None:
            lag = m.replication.lag_seconds
            already_paired = any(p.target_host == host for p in lagging + broken)
            if not already_paired and primary_host:
                if lag >= lag_critical_sec:
                    lagging.append(ReplicationPair(
                        source_host=primary_host, target_host=host,
                        lag_seconds=lag, status="LAG_CRITICAL",
                    ))
                elif lag >= lag_warning_sec:
                    lagging.append(ReplicationPair(
                        source_host=primary_host, target_host=host,
                        lag_seconds=lag, status="LAG_WARNING",
                    ))

    analysis = PGReplicationAnalysis(
        primary_host=primary_host,
        replica_details=replicas,
        wal_sender_count=wal_sender_count,
        replication_slots=slots,
        inactive_slots=inactive_slots,
    )
    return analysis, broken, lagging


def _to_int(v) -> int | None:
    try:
        return int(v) if v is not None else None
    except (TypeError, ValueError):
        return None


def _to_float(v) -> float | None:
    try:
        return float(v) if v is not None else None
    except (TypeError, ValueError):
        return None
