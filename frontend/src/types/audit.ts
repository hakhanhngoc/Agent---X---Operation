export interface AuditLog {
  id: number;
  occurredAt: string;
  userId: number | null;
  username: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  beforeValue: Record<string, unknown> | null;
  afterValue: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export interface AuditFilter {
  from?: string;
  to?: string;
  userId?: number;
  entityType?: string;
  action?: string;
}

export const AUDIT_ACTIONS = [
  "CREATE", "UPDATE", "DELETE", "SOFT_DELETE", "RESTORE",
  "IMPORT", "EXPORT", "ROLE_CHANGE", "STATUS_CHANGE",
  "RELATIONSHIP_CREATE", "RELATIONSHIP_DELETE",
  "PERMISSION_GRANT", "PERMISSION_REVOKE", "OTHER",
] as const;
