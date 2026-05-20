from typing import Any

from pydantic import BaseModel


class ProcessInfo(BaseModel):
    pid: int
    user: str
    cpu_percent: float
    mem_percent: float
    command: str


class CpuMetrics(BaseModel):
    cpu_usage_percent: float | None = None
    cpu_load_avg_1m: float | None = None
    cpu_load_avg_5m: float | None = None
    cpu_load_avg_15m: float | None = None
    cpu_iowait_percent: float | None = None
    cpu_steal_percent: float | None = None
    num_cpu_cores: int | None = None
    top_cpu_processes: list[ProcessInfo] = []


class RamMetrics(BaseModel):
    ram_total_mb: int | None = None
    ram_used_mb: int | None = None
    ram_used_percent: float | None = None
    ram_available_mb: int | None = None
    ram_cached_mb: int | None = None
    swap_total_mb: int | None = None
    swap_used_mb: int | None = None
    swap_used_percent: float | None = None
    oom_kill_count: int = 0
    top_ram_processes: list[ProcessInfo] = []


class DiskPartition(BaseModel):
    mount_point: str
    filesystem: str | None = None
    size_gb: float | None = None
    used_gb: float | None = None
    used_percent: float | None = None
    inode_used_percent: float | None = None


class DiskIoMetrics(BaseModel):
    device: str
    read_iops: float | None = None
    write_iops: float | None = None
    read_mbps: float | None = None
    write_mbps: float | None = None
    await_ms: float | None = None
    util_percent: float | None = None


class DiskMetrics(BaseModel):
    partitions: list[DiskPartition] = []
    io_stats: list[DiskIoMetrics] = []


class NetworkInterface(BaseModel):
    name: str
    rx_mbps: float | None = None
    tx_mbps: float | None = None
    rx_errors: int = 0
    tx_errors: int = 0
    rx_drops: int = 0
    tx_drops: int = 0


class NetworkMetrics(BaseModel):
    interfaces: list[NetworkInterface] = []
    established_connections: int | None = None
    time_wait_connections: int | None = None
    close_wait_connections: int | None = None


class SystemMetrics(BaseModel):
    uptime_seconds: float | None = None
    last_reboot_time: str | None = None
    zombie_process_count: int = 0
    total_processes: int | None = None
    open_file_descriptors: int | None = None
    fd_limit: int | None = None
    failed_systemd_services: list[str] = []
    system_clock_offset_sec: float | None = None
    kernel_version: str | None = None
    os_info: str | None = None
    last_syslog_errors: list[str] = []


class CurrentMetrics(BaseModel):
    cpu: CpuMetrics = CpuMetrics()
    ram: RamMetrics = RamMetrics()
    disk: DiskMetrics = DiskMetrics()
    network: NetworkMetrics = NetworkMetrics()
    system: SystemMetrics = SystemMetrics()


class RawMetrics(BaseModel):
    """Output từ collector: metrics + lỗi thu thập."""

    server_ip: str
    hostname: str | None = None
    metrics: CurrentMetrics = CurrentMetrics()
    raw_outputs: dict[str, str] = {}  # debug: command_name → stdout
    collection_errors: list[str] = []
    collected_at: str  # ISO timestamp
    duration_seconds: float = 0.0

    def to_llm_dict(self) -> dict[str, Any]:
        """Trả về dict gọn để feed vào prompt — bỏ raw_outputs."""
        d = self.model_dump(exclude={"raw_outputs"})
        return d
