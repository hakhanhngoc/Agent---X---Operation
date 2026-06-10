// Types cho Redis Health Agent — mirror Python pydantic.

export type RedisOverallStatus = "HEALTHY" | "WARNING" | "CRITICAL" | "UNREACHABLE";
export type RedisSeverity = "INFO" | "WARNING" | "CRITICAL";
export type RedisDeployment =
  | "STANDALONE"
  | "REPLICATION"
  | "CLUSTER"
  | "SENTINEL"
  | "UNKNOWN";

export interface RedisIssue {
  severity: RedisSeverity;
  category: string;
  title: string;
  message: string;
}

export interface RedisNodeSection {
  key: string;
  label: string;
  ok: boolean;
  summary: string;
  details: Record<string, unknown>;
}

export interface RedisSlowLogEntry {
  id: number;
  timestamp: number;
  duration_us: number;
  command: string;
  client: string | null;
}

export interface RedisClientInfo {
  id: number | null;
  addr: string | null;
  name: string | null;
  age_seconds: number | null;
  idle_seconds: number | null;
  db: number | null;
  cmd: string | null;
  flags: string | null;
}

export interface RedisNodeReport {
  host: string;
  port: number;
  role: string | null;
  reachable: boolean;
  error: string | null;
  sections: RedisNodeSection[];
  slowlog: RedisSlowLogEntry[];
  clients: RedisClientInfo[];
}

export interface RedisHealthReport {
  id: string;
  ci_id: number;
  ci_code: string;
  ci_name: string;
  checked_at: string;
  duration_ms: number;
  overall_status: RedisOverallStatus;
  health_score: number;
  cluster_mode: boolean;
  deployment: RedisDeployment;
  nodes: RedisNodeReport[];
  issues: RedisIssue[];
  summary: Record<string, unknown>;
}

export interface RedisHistoryItem {
  id: string;
  ci_id: number;
  ci_code: string;
  ci_name: string;
  overall_status: RedisOverallStatus;
  health_score: number;
  checked_at: string;
  duration_ms: number;
  node_count: number;
  issue_count: number;
  deployment: RedisDeployment;
}

export interface RedisAgentServiceHealth {
  status: "ok";
  history_count: number;
}

export interface RedisCheckResponse {
  history_id: string;
  report: RedisHealthReport;
}
