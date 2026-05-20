package vn.fpt.agentx.common.audit;

/**
 * Marker interface for entities that should produce audit_log entries.
 * Provides id + display fields for audit serialization. Default impl read
 * via reflection in AuditEntityListener for entities not implementing this.
 */
public interface Auditable {

    /** Stable entity type label, e.g. "user", "ci_server" */
    String auditEntityType();

    /** Stable id used in audit_log.entity_id */
    String auditEntityId();
}
