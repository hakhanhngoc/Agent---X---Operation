export type IncidentSeverity = "ERROR" | "WARNING" | "INFO";
export type IncidentStatus = "OPEN" | "INVESTIGATING" | "RESOLVED" | "CLOSED";
export type IncidentSource = "MANUAL" | "MONITORING" | "TICKET";

export interface Incident {
  id: number;
  code: string;
  title: string;
  description: string | null;
  severity: IncidentSeverity;
  status: IncidentStatus;
  source: IncidentSource;
  sourceRef: string | null;
  ciId: number | null;
  openedAt: string;
  openedBy: number | null;
  closedAt: string | null;
  closedBy: number | null;
  resolution: string | null;
}

export interface IncidentSuspect {
  id: number;
  incidentId: number;
  ciId: number;
  ciCode: string | null;
  ciName: string | null;
  ciResourceType: string | null;
  score: number;
  depth: number;
  reason: string | null;
  ruleCode: string | null;
  runbookId: number | null;
  createdAt: string;
}

export type IncidentEventType =
  | "OPENED" | "COMMENT" | "STATUS_CHANGE" | "SUSPECT_ADDED"
  | "RUNBOOK_APPLIED" | "RESOLVED" | "CLOSED" | "REOPENED";

export interface IncidentEvent {
  id: number;
  incidentId: number;
  type: IncidentEventType;
  message: string | null;
  metadata: Record<string, unknown>;
  occurredAt: string;
  occurredBy: number | null;
}

export interface IncidentDetail {
  incident: Incident;
  suspects: IncidentSuspect[];
  timeline: IncidentEvent[];
}

export interface IncidentRequest {
  title: string;
  description?: string;
  severity: IncidentSeverity;
  ciId?: number;
  source?: IncidentSource;
  sourceRef?: string;
}

export interface IncidentSearchFilter {
  q?: string;
  statuses?: IncidentStatus[];
  severities?: IncidentSeverity[];
  sources?: IncidentSource[];
  ciId?: number;
}
