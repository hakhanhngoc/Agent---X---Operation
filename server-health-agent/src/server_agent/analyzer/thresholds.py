"""Ngưỡng cảnh báo cho từng metric. Có thể override qua env vars."""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Thresholds:
    cpu_warning: float = 80.0
    cpu_critical: float = 90.0
    ram_warning: float = 85.0
    ram_critical: float = 95.0
    ram_available_warning_mb: int = 1024
    ram_available_critical_mb: int = 256
    swap_warning: float = 50.0
    swap_critical: float = 80.0
    disk_warning: float = 80.0
    disk_critical: float = 90.0
    inode_warning: float = 80.0
    inode_critical: float = 90.0
    iowait_warning: float = 20.0
    iowait_critical: float = 40.0
    steal_warning: float = 5.0
    steal_critical: float = 10.0
    disk_await_warning_ms: float = 20.0
    disk_await_critical_ms: float = 100.0
    disk_util_warning: float = 70.0
    disk_util_critical: float = 90.0
    time_wait_warning: int = 1000
    time_wait_critical: int = 5000
    close_wait_warning: int = 100
    close_wait_critical: int = 500
    clock_offset_warning_sec: float = 1.0
    oom_warning_count: int = 0  # bất kỳ OOM nào > 0 là warning
    oom_critical_count: int = 3


def _env_float(name: str, default: float) -> float:
    val = os.getenv(name)
    try:
        return float(val) if val is not None else default
    except ValueError:
        return default


def _env_int(name: str, default: int) -> int:
    val = os.getenv(name)
    try:
        return int(val) if val is not None else default
    except ValueError:
        return default


def load_thresholds_from_env() -> Thresholds:
    return Thresholds(
        cpu_warning=_env_float("CPU_WARNING_THRESHOLD", 80.0),
        cpu_critical=_env_float("CPU_CRITICAL_THRESHOLD", 90.0),
        ram_warning=_env_float("RAM_WARNING_THRESHOLD", 85.0),
        ram_critical=_env_float("RAM_CRITICAL_THRESHOLD", 95.0),
        swap_warning=_env_float("SWAP_WARNING_THRESHOLD", 50.0),
        swap_critical=_env_float("SWAP_CRITICAL_THRESHOLD", 80.0),
        disk_warning=_env_float("DISK_WARNING_THRESHOLD", 80.0),
        disk_critical=_env_float("DISK_CRITICAL_THRESHOLD", 90.0),
        iowait_warning=_env_float("IOWAIT_WARNING_THRESHOLD", 20.0),
        iowait_critical=_env_float("IOWAIT_CRITICAL_THRESHOLD", 40.0),
    )
