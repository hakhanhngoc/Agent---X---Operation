export type ItsmSystem = "JIRA" | "SERVICENOW";
export type ItsmTestStatus = "OK" | "FAILED";
export type TicketStatusCategory = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED" | "UNKNOWN";

export interface ItsmConfig {
  id: number;
  code: string;
  name: string;
  system: ItsmSystem;
  baseUrl: string;
  hasAuthToken: boolean;
  username: string | null;
  hasPassword: boolean;
  projectKey: string | null;
  defaultIssueType: string | null;
  hasWebhookSecret: boolean;
  fieldMapping: Record<string, unknown>;
  enabled: boolean;
  lastTestAt: string | null;
  lastTestStatus: ItsmTestStatus | null;
  lastTestError: string | null;
}

export interface ItsmConfigRequest {
  code: string;
  name: string;
  system: ItsmSystem;
  baseUrl: string;
  authToken?: string;
  username?: string;
  password?: string;
  projectKey?: string;
  defaultIssueType?: string;
  webhookSecret?: string;
  fieldMapping?: Record<string, unknown>;
  enabled?: boolean;
}

export interface Ticket {
  id: number;
  ciId: number | null;
  configId: number;
  configCode: string;
  externalId: string;
  externalUrl: string | null;
  title: string | null;
  status: string | null;
  statusCategory: TicketStatusCategory | null;
  priority: string | null;
  assignee: string | null;
  reporter: string | null;
  issueType: string | null;
  openedAt: string | null;
  closedAt: string | null;
  lastSyncedAt: string;
}

export interface CreateTicketRequest {
  configId: number;
  ciId?: number;
  summary: string;
  description?: string;
  issueType?: string;
  priority?: string;
  assignee?: string;
}

export interface LinkTicketRequest {
  configId: number;
  ciId?: number;
  externalId: string;
}
