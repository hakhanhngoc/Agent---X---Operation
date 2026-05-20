export type SecuritySeverity = "INFO" | "WARNING" | "ERROR" | "CRITICAL";

export interface SecurityEvent {
  id: number;
  eventType: string;
  severity: SecuritySeverity;
  userId: number | null;
  username: string | null;
  clientIp: string | null;
  userAgent: string | null;
  targetEntity: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
  occurredAt: string;
}
