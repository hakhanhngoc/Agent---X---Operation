package vn.fpt.agentx.inventory.notification.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.repository.NotificationEventRepository;

import java.util.HashMap;

/**
 * Lắng nghe {@link DomainEvent} (Spring ApplicationEvent) và ghi vào bảng outbox sau khi
 * transaction gốc commit. Nếu tx rollback → event KHÔNG được ghi (đúng theo outbox pattern).
 *
 * Listener chạy async để không block request thread; ghi outbox trong tx riêng.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class NotificationOutboxWriter {

    private final NotificationEventRepository eventRepo;

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onDomainEvent(DomainEvent evt) {
        try {
            NotificationEvent e = new NotificationEvent();
            e.setEventType(evt.eventType());
            e.setEntityType(evt.entityType());
            e.setEntityId(evt.entityId());
            e.setSeverity(evt.severity() == null ? "INFO" : evt.severity().name());
            e.setPayload(evt.payload() == null ? new HashMap<>() : new HashMap<>(evt.payload()));
            e.setOccurredAt(evt.occurredAt());
            e.setActorUserId(evt.actorUserId());
            e.setStatus(NotificationEvent.Status.PENDING);
            eventRepo.save(e);
            log.debug("Outbox saved {} (entity={}:{})", evt.eventType(), evt.entityType(), evt.entityId());
        } catch (Exception ex) {
            // Outbox ghi lỗi → log + drop. Tránh re-throw để không lan ra request.
            log.error("Failed to persist outbox event {}: {}", evt.eventType(), ex.getMessage(), ex);
        }
    }
}
