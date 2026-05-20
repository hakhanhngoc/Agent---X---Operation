// Mirror các Pydantic model trong server-health-agent (src/server_agent/models).
// KHÔNG share runtime — chỉ kiểu TypeScript để FE typecheck.

export interface ServerInput {
  ip: string;
  os_type: "linux" | "windows";
  username: string;
  password?: string | null;
  ssh_key_path?: string | null;
  ssh_port: number;
  hostname?: string | null;
}

export interface ProcessInfo {
  pid: number;
  user: string;
  cpu_percent: number;
  mem_percent: number;
  command: string;
}

export interface CpuMetrics {
  cpu_usage_percent: number | null;
  cpu_load_avg_1m: number | null;
  cpu_load_avg_5m: number | null;
  cpu_load_avg_15m: number | null;
  cpu_iowait_percent: number | null;
  cpu_steal_percent: number | null;
  num_cpu_cores: number | null;
  top_cpu_processes: ProcessInfo[];
}

export interface RamMetrics {
  ram_total_mb: number | null;
  ram_used_mb: number | null;
  ram_used_percent: number | null;
  ram_available_mb: number | null;
  swap_total_mb: number | null;
  swap_used_mb: number | null;
  swap_used_percent: number | null;
  oom_kill_count: number;
  top_ram_processes: ProcessInfo[];
}

export interface DiskPartition {
  mount_point: string;
  filesystem: string | null;
  size_gb: number | null;
  used_gb: number | null;
  used_percent: number | null;
  inode_used_percent: number | null;
}

export interface DiskIoMetrics {
  device: string;
  read_iops: number | null;
  write_iops: number | null;
  read_mbps: number | null;
  write_mbps: number | null;
  await_ms: number | null;
  util_percent: number | null;
}

export interface NetworkInterface {
  name: string;
  rx_mbps: number | null;
  tx_mbps: number | null;
  rx_errors: number;
  tx_errors: number;
  rx_drops: number;
  tx_drops: number;
}

export interface CurrentMetrics {
  cpu: CpuMetrics;
  ram: RamMetrics;
  disk: { partitions: DiskPartition[]; io_stats: DiskIoMetrics[] };
  network: {
    interfaces: NetworkInterface[];
    established_connections: number | null;
    time_wait_connections: number | null;
    close_wait_connections: number | null;
  };
  system: {
    uptime_seconds: number | null;
    last_reboot_time: string | null;
    zombie_process_count: number;
    total_processes: number | null;
    open_file_descriptors: number | null;
    fd_limit: number | null;
    failed_systemd_services: string[];
    system_clock_offset_sec: number | null;
    kernel_version: string | null;
    os_info: string | null;
    last_syslog_errors: string[];
  };
}

export type Severity = "CRITICAL" | "WARNING" | "INFO";
export type OverallStatus = "HEALTHY" | "WARNING" | "CRITICAL" | "UNREACHABLE";

export interface Issue {
  severity: Severity;
  category: string;
  title: string;
  detail: string;
  metric_value: string;
  threshold: string;
  evidence: string[];
}

export interface Recommendation {
  priority: number;
  action: string;
  reason: string;
  risk_if_done: string;
  risk_if_not_done: string;
  rollback_plan: string;
  requires_approval_level: "L1" | "L2" | "L3";
  commands: string[];
}

export interface MetricTrend {
  metric_name: string;
  direction: "UP" | "DOWN" | "FLAT" | "SPIKE";
  slope_per_day: number | null;
  spike_count: number;
  summary: string;
  days_until_critical: number | null;
}

export interface TrendAnalysis {
  trends: MetricTrend[];
  anomalies: string[];
}

export interface LlmUsage {
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  attempts: number;
  skipped: boolean;
  skip_reason: "llm_disabled" | "unreachable" | "all_retries_failed" | null;
  estimated_cost_usd: number | null;
}

export interface ServerHealthReport {
  server_ip: string;
  hostname: string | null;
  check_timestamp: string;
  check_duration_seconds: number;
  overall_status: OverallStatus;
  health_score: number;
  issues: Issue[];
  current_metrics: CurrentMetrics;
  trend_analysis: TrendAnalysis | null;
  recommendations: Recommendation[];
  llm_analysis_summary: string;
  llm_usage: LlmUsage | null;
  collection_errors: string[];
}

export interface CheckResponse {
  history_id: string;
  report: ServerHealthReport;
}

export interface HistorySummary {
  id: string;
  server_ip: string;
  hostname: string | null;
  checked_at: string;
  overall_status: OverallStatus;
  health_score: number;
  duration_seconds: number;
  issue_count: number;
}
