package vn.fpt.agentx.inventory.notification.event;

/**
 * Hằng số tên event để tránh typo. UI subscription matrix đọc danh sách này
 * qua endpoint {@code GET /api/v1/notifications/event-types}.
 */
public final class DomainEventTypes {

    private DomainEventTypes() {}

    public static final String CI_STATUS_CHANGED      = "CI_STATUS_CHANGED";
    public static final String CI_CREATED             = "CI_CREATED";
    public static final String CI_DELETED             = "CI_DELETED";
    public static final String SSL_EXPIRING           = "SSL_EXPIRING";
    public static final String SSL_EXPIRED            = "SSL_EXPIRED";
    public static final String LICENSE_EXPIRING       = "LICENSE_EXPIRING";
    public static final String LICENSE_EXPIRED        = "LICENSE_EXPIRED";
    public static final String CONTRACT_EXPIRING      = "CONTRACT_EXPIRING";
    public static final String CONTRACT_EXPIRED       = "CONTRACT_EXPIRED";
    public static final String WARRANTY_EXPIRING      = "WARRANTY_EXPIRING";
    public static final String IMPORT_JOB_FAILED      = "IMPORT_JOB_FAILED";
    public static final String IMPORT_JOB_COMPLETED   = "IMPORT_JOB_COMPLETED";
    public static final String USER_LOCKED            = "USER_LOCKED";
    public static final String CI_HEALTH_DOWN         = "CI_HEALTH_DOWN";
    public static final String CI_HEALTH_RECOVERED    = "CI_HEALTH_RECOVERED";
    public static final String MONITORING_SOURCE_FAILED = "MONITORING_SOURCE_FAILED";
    public static final String TICKET_CREATED        = "TICKET_CREATED";
    public static final String TICKET_STATUS_CHANGED = "TICKET_STATUS_CHANGED";
    public static final String TICKET_RESOLVED       = "TICKET_RESOLVED";
    public static final String TICKET_CLOSED         = "TICKET_CLOSED";
    public static final String INCIDENT_OPENED        = "INCIDENT_OPENED";
    public static final String INCIDENT_STATUS_CHANGED = "INCIDENT_STATUS_CHANGED";
    public static final String INCIDENT_RESOLVED      = "INCIDENT_RESOLVED";
    public static final String INCIDENT_CLOSED        = "INCIDENT_CLOSED";

    // V14 — Service Inventory
    public static final String SERVICE_CREATED         = "SERVICE_CREATED";
    public static final String SERVICE_STATE_CHANGED   = "SERVICE_STATE_CHANGED";
    public static final String SERVICE_DEGRADED        = "SERVICE_DEGRADED";
    public static final String SERVICE_OUTAGE          = "SERVICE_OUTAGE";
    public static final String SERVICE_RECOVERED       = "SERVICE_RECOVERED";
    public static final String SERVICE_SLA_BREACH      = "SERVICE_SLA_BREACH";

    public static final String[] ALL = {
            CI_STATUS_CHANGED, CI_CREATED, CI_DELETED,
            SSL_EXPIRING, SSL_EXPIRED,
            LICENSE_EXPIRING, LICENSE_EXPIRED,
            CONTRACT_EXPIRING, CONTRACT_EXPIRED,
            WARRANTY_EXPIRING,
            IMPORT_JOB_FAILED, IMPORT_JOB_COMPLETED,
            USER_LOCKED,
            CI_HEALTH_DOWN, CI_HEALTH_RECOVERED, MONITORING_SOURCE_FAILED,
            TICKET_CREATED, TICKET_STATUS_CHANGED, TICKET_RESOLVED, TICKET_CLOSED,
            INCIDENT_OPENED, INCIDENT_STATUS_CHANGED, INCIDENT_RESOLVED, INCIDENT_CLOSED,
            SERVICE_CREATED, SERVICE_STATE_CHANGED,
            SERVICE_DEGRADED, SERVICE_OUTAGE, SERVICE_RECOVERED, SERVICE_SLA_BREACH
    };
}
