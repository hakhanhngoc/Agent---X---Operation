package vn.fpt.agentx.common.audit;

public enum AuditAction {
    CREATE,
    UPDATE,
    DELETE,
    SOFT_DELETE,
    RESTORE,
    IMPORT,
    EXPORT,
    ROLE_CHANGE,
    STATUS_CHANGE,
    RELATIONSHIP_CREATE,
    RELATIONSHIP_DELETE,
    PERMISSION_GRANT,
    PERMISSION_REVOKE,
    OTHER
}
