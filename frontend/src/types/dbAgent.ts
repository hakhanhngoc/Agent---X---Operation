// Mirror các Pydantic model trong database-health-agent (cluster-aware).
// KHÔNG share runtime — chỉ kiểu TypeScript để FE typecheck.

import type { LlmUsage } from "./serverAgent";

export type DbClusterStatus =
  | "HEALTHY"
  | "DEGRADED"
  | "CRITICAL"
  | "SPLIT_BRAIN"
  | "PARTIAL_DOWN"
  | "DOWN";

export type DbNodeStatus = "HEALTHY" | "WARNING" | "CRITICAL" | "UNREACHABLE";

export type DbSeverity = "CRITICAL" | "WARNING" | "INFO";

export interface DbIssue {
  severity: DbSeverity;
  category: string;
  title: string;
  detail: string;
  metric_value?: string;
  threshold?: string;
  evidence?: string[];
}

export interface DbClusterIssue {
  severity: DbSeverity;
  category: string;
  title: string;
  detail: string;
  affected_nodes?: string[];
  evidence?: string[];
}

export interface DbRecommendation {
  priority: number;
  scope: "CLUSTER" | "NODE" | "OS";
  target_node?: string | null;
  action: string;
  reason: string;
  risk_if_done: string;
  risk_if_not_done: string;
  rollback_plan: string;
  layer: "OS" | "DB" | "REPLICATION" | "LOG_INVESTIGATION" | "CLUSTER_CONFIG";
  requires_approval_level: string;
  sql_commands?: string[];
  os_commands?: string[];
  requires_maintenance_window?: boolean;
}

export interface OSDBCorrelation {
  severity: string;
  node_host: string;
  os_issue: string;
  db_symptom: string;
  correlation_type: "LIKELY_CAUSE" | "CONTRIBUTING_FACTOR" | "COINCIDENCE";
  explanation: string;
  recommended_layer: "OS" | "DB" | "BOTH";
}

export interface CrossNodeCorrelation {
  severity: string;
  affected_nodes: string[];
  pattern: string;
  explanation: string;
  likely_cause: string;
}

export interface NodeHealthReport {
  node_host: string;
  node_name?: string | null;
  role: string;
  detected_role?: string | null;
  role_mismatch?: boolean;
  node_status: DbNodeStatus;
  node_health_score: number;
  db_version?: string | null;
  db_metrics?: Record<string, unknown> | null;
  log_analysis?: Record<string, unknown> | null;
  server_report?: Record<string, unknown> | null;
  issues: DbIssue[];
  os_db_correlations: OSDBCorrelation[];
  collection_errors?: string[];
}

export interface ReplicationPair {
  source_host: string;
  target_host: string;
  lag_seconds?: number | null;
  status: string;
  error_message?: string | null;
}

export interface ReplicationHealth {
  overall_status: string;
  max_lag_seconds?: number | null;
  max_lag_node?: string | null;
  broken_pairs: ReplicationPair[];
  lagging_pairs: ReplicationPair[];
}

export interface TopologyAnalysis {
  topology_type: string;
  replication_healthy: boolean;
  replication_issues: string[];
  pg_replication?: Record<string, unknown> | null;
  mysql_replication?: Record<string, unknown> | null;
  galera?: Record<string, unknown> | null;
  oracle_rac?: Record<string, unknown> | null;
  oracle_dataguard?: Record<string, unknown> | null;
}

export interface ClusterStatus {
  status: DbClusterStatus;
  available_nodes: number;
  total_nodes: number;
  quorum_ok?: boolean | null;
  data_loss_risk: boolean;
  service_impact: string;
}

export interface DatabaseClusterHealthReport {
  cluster_name: string;
  db_type: string;
  topology: string;
  environment: string;
  check_timestamp: string;
  check_duration_seconds: number;
  cluster_status: ClusterStatus;
  cluster_health_score: number;
  cluster_issues: DbClusterIssue[];
  node_reports: NodeHealthReport[];
  topology_analysis?: TopologyAnalysis | null;
  replication_health?: ReplicationHealth | null;
  cross_node_correlations: CrossNodeCorrelation[];
  os_db_correlations: OSDBCorrelation[];
  recommendations: DbRecommendation[];
  llm_analysis_summary: string;
  llm_usage?: LlmUsage | null;
  collection_errors?: Record<string, string[]>;
}

export interface DbCheckResponse {
  history_id: string;
  report: DatabaseClusterHealthReport;
}

export interface DbHistorySummary {
  id: string;
  cluster_name: string;
  db_type: string;
  topology: string;
  checked_at: string;
  cluster_status: DbClusterStatus;
  cluster_health_score: number;
  duration_seconds: number;
  node_count: number;
  issue_count: number;
}
