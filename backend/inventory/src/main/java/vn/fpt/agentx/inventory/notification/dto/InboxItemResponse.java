package vn.fpt.agentx.inventory.notification.dto;

import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;

import java.time.Instant;
import java.util.Map;

public record InboxItemResponse(
        Long deliveryId,
        Long eventId,
        String eventType,
        String entityType,
        String entityId,
        String severity,
        String subject,
        String body,
        Instant occurredAt,
        Instant readAt,
        Map<String, Object> payload
) {
    public static InboxItemResponse from(NotificationDelivery d, NotificationEvent e,
                                          String subject, String body) {
        return new InboxItemResponse(
                d.getId(), e.getId(), e.getEventType(),
                e.getEntityType(), e.getEntityId(), e.getSeverity(),
                subject, body, e.getOccurredAt(), d.getReadAt(), e.getPayload());
    }
}
