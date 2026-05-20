package vn.fpt.agentx.common.audit;

import java.time.Instant;
import java.util.Map;

public record AuditLogResponse(
        Long id,
        Instant occurredAt,
        Long userId,
        String username,
        String action,
        String entityType,
        String entityId,
        Map<String, Object> beforeValue,
        Map<String, Object> afterValue,
        String ipAddress,
        String userAgent,
        String requestId
) {
    public static AuditLogResponse from(AuditLog log) {
        return new AuditLogResponse(
                log.getId(),
                log.getOccurredAt(),
                log.getUserId(),
                log.getUsername(),
                log.getAction(),
                log.getEntityType(),
                log.getEntityId(),
                log.getBeforeValue(),
                log.getAfterValue(),
                log.getIpAddress(),
                log.getUserAgent(),
                log.getRequestId()
        );
    }
}
