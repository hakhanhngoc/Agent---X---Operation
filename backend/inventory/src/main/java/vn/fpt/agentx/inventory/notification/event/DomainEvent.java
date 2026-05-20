package vn.fpt.agentx.inventory.notification.event;

import java.time.Instant;
import java.util.Map;

/**
 * Domain event được publish qua Spring {@link org.springframework.context.ApplicationEventPublisher}.
 *
 * Một listener AFTER_COMMIT sẽ ghi vào bảng {@code notification_event} (outbox).
 * Dispatcher (Quartz/scheduled job) sau đó đọc outbox và fan-out qua các channel:
 * INBOX (in-app), EMAIL, WEBHOOK.
 *
 * Nguyên tắc:
 * - {@code eventType} dùng SNAKE_CASE để khớp với subscription matrix UI
 * - {@code payload} chứa data đủ để render template mà KHÔNG cần query thêm
 */
public record DomainEvent(
        String eventType,
        String entityType,
        String entityId,
        Severity severity,
        Map<String, Object> payload,
        Instant occurredAt,
        Long actorUserId
) {
    public enum Severity { INFO, WARNING, ERROR }

    public static DomainEvent of(String eventType, String entityType, Object entityId,
                                 Severity severity, Map<String, Object> payload, Long actorUserId) {
        return new DomainEvent(
                eventType,
                entityType,
                entityId == null ? null : entityId.toString(),
                severity == null ? Severity.INFO : severity,
                payload == null ? Map.of() : payload,
                Instant.now(),
                actorUserId
        );
    }
}
