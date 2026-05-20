export type MonitoringSourceType = "ZABBIX" | "PROMETHEUS";
export type PollStatus = "OK" | "FAILED" | "UNKNOWN";
export type HealthStatus = "UP" | "DOWN" | "DEGRADED" | "UNKNOWN";
export type HealthSeverity = "INFO" | "WARNING" | "ERROR";

export interface MonitoringSource {
  id: number;
  code: string;
  name: string;
  type: MonitoringSourceType;
  baseUrl: string;
  hasAuthToken: boolean;
  username: string | null;
  hasPassword: boolean;
  timeoutMs: number;
  enabled: boolean;
  pollIntervalSeconds: number;
  extraConfig: Record<string, unknown>;
  lastPollAt: string | null;
  lastPollStatus: PollStatus | null;
  lastPollError: string | null;
}

export interface MonitoringSourceRequest {
  code: string;
  name: string;
  type: MonitoringSourceType;
  baseUrl: string;
  authToken?: string;
  username?: string;
  password?: string;
  timeoutMs?: number;
  enabled?: boolean;
  pollIntervalSeconds?: number;
  extraConfig?: Record<string, unknown>;
}

export interface CiMonitoringLink {
  id: number;
  ciId: number;
  sourceId: number;
  sourceCode: string;
  sourceName: string;
  externalRef: string;
  autoMatched: boolean;
  enabled: boolean;
  createdAt: string;
}

export interface CiSourceHealth {
  sourceId: number;
  sourceCode: string | null;
  sourceName: string | null;
  externalRef: string;
  status: HealthStatus;
  severity: HealthSeverity;
  message: string | null;
  metrics: Record<string, unknown>;
  polledAt: string;
  lastChangedAt: string;
}

export interface CiHealth {
  ciId: number;
  overallStatus: HealthStatus;
  overallSeverity: HealthSeverity;
  summary: string;
  perSource: CiSourceHealth[];
  updatedAt: string | null;
}

export interface AutoMatchResult {
  totalTargets: number;
  created: number;
  skipped: number;
  ambiguous: number;
  unmatched: string[];
}
