"""Ngưỡng cảnh báo cho DB metrics. Override qua env vars."""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class DBThresholds:
    # Connections
    conn_used_warning: float = 70.0
    conn_used_critical: float = 90.0
    blocked_sessions_warning: int = 5
    blocked_sessions_critical: int = 20

    # Cache hit ratio (lower is worse)
    buffer_hit_warning: float = 95.0
    buffer_hit_critical: float = 90.0

    # Replication
    repl_lag_warning_sec: float = 60.0
    repl_lag_critical_sec: float = 300.0

    # PG slots
    pg_slot_wal_warning_gb: float = 10.0
    pg_slot_wal_critical_gb: float = 50.0

    # Galera
    galera_fc_warning: float = 0.05
    galera_fc_critical: float = 0.25
    galera_queue_warning: float = 1.0
    galera_queue_critical: float = 5.0

    # Locks
    lock_wait_warning_sec: float = 30.0
    lock_wait_critical_sec: float = 120.0


def _env_float(name: str, default: float) -> float:
    v = os.getenv(name)
    try:
        return float(v) if v is not None else default
    except ValueError:
        return default


def _env_int(name: str, default: int) -> int:
    v = os.getenv(name)
    try:
        return int(v) if v is not None else default
    except ValueError:
        return default


def load_thresholds_from_env() -> DBThresholds:
    return DBThresholds(
        conn_used_warning=_env_float("CONN_WARNING_PERCENT", 70.0),
        conn_used_critical=_env_float("CONN_CRITICAL_PERCENT", 90.0),
        repl_lag_warning_sec=_env_float("REPLICATION_LAG_WARNING_SEC", 60.0),
        repl_lag_critical_sec=_env_float("REPLICATION_LAG_CRITICAL_SEC", 300.0),
        pg_slot_wal_warning_gb=_env_float("PG_INACTIVE_SLOT_WAL_WARNING_GB", 10.0),
        pg_slot_wal_critical_gb=_env_float("PG_INACTIVE_SLOT_WAL_CRITICAL_GB", 50.0),
        galera_fc_warning=_env_float("GALERA_FLOW_CONTROL_WARNING", 0.05),
        galera_fc_critical=_env_float("GALERA_FLOW_CONTROL_CRITICAL", 0.25),
    )
