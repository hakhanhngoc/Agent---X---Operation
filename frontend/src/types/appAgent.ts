// Types cho Application Health Agent — mirror Python pydantic models.

export type AppOverallStatus = "HEALTHY" | "WARNING" | "CRITICAL" | "UNREACHABLE";
export type AppSeverity = "INFO" | "WARNING" | "CRITICAL";

export const HEALTH_CHECK_PROFILES = [
  "GENERIC_HTTP",
  "SPRING_BOOT_ACTUATOR",
  "NODE_HEALTH_JSON",
  "NGINX_STATUS",
  "WEB_PAGE_ASSERT",
  "REST_API_MULTI",
  "TOMCAT_MANAGER",
  "PROMETHEUS_METRICS",
  "REDIS_PING",
  "POSTGRES_PING",
  "MYSQL_PING",
  "SMTP_BANNER",
  "MINIO_HEALTH",
  "CADDY_ADMIN",
  "TURN_STUN_BIND",
] as const;
export type HealthCheckProfile = (typeof HEALTH_CHECK_PROFILES)[number];

export interface AppHttpProbeResult {
  url: string;
  status_code: number | null;
  response_time_ms: number | null;
  error: string | null;
}

export interface AppTcpProbeResult {
  host: string;
  port: number;
  open: boolean;
  response_time_ms: number | null;
  error: string | null;
}

export interface AppIssue {
  severity: AppSeverity;
  category: string;
  title: string;
  message: string;
}

export interface ProfileSection {
  key: string;
  label: string;
  ok: boolean;
  summary: string;
  details: Record<string, unknown>;
}

export interface ApplicationHealthReport {
  id: string;
  ci_id: number;
  ci_code: string;
  ci_name: string;
  profile: HealthCheckProfile;
  checked_at: string;
  duration_ms: number;
  overall_status: AppOverallStatus;
  health_score: number;
  http_probe: AppHttpProbeResult | null;
  tcp_probe: AppTcpProbeResult | null;
  issues: AppIssue[];
  sections: ProfileSection[];
}

export interface AppHistoryItem {
  id: string;
  ci_id: number;
  ci_code: string;
  ci_name: string;
  profile: HealthCheckProfile;
  overall_status: AppOverallStatus;
  health_score: number;
  checked_at: string;
  duration_ms: number;
  issue_count: number;
}

export interface AppAgentServiceHealth {
  status: "ok";
  history_count: number;
}

export interface AppCheckResponse {
  history_id: string;
  report: ApplicationHealthReport;
}
