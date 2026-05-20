package vn.fpt.agentx.inventory.notification.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.entity.User;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;
import vn.fpt.agentx.inventory.notification.entity.WebhookEndpoint;
import vn.fpt.agentx.inventory.notification.repository.NotificationDeliveryRepository;
import vn.fpt.agentx.inventory.notification.repository.NotificationEventRepository;
import vn.fpt.agentx.inventory.notification.repository.NotificationSubscriptionRepository;
import vn.fpt.agentx.inventory.notification.repository.WebhookEndpointRepository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Polling dispatcher chạy mỗi {@code app.notification.dispatch.poll-ms} (mặc định 5s).
 *
 * Mỗi lần fire:
 * 1. Lấy tối đa N event PENDING
 * 2. Cho mỗi event:
 *    a. Tìm user nào subscribe INBOX + EMAIL → tạo {@link NotificationDelivery}
 *    b. Tìm webhook endpoint match event_type → tạo delivery WEBHOOK
 * 3. Mark event DISPATCHED
 *
 * Delivery sender (Email + Webhook) chạy ở job khác, đọc PENDING delivery.
 * INBOX không cần "gửi" — chỉ tồn tại trong DB là đủ.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class NotificationDispatcher {

    private final NotificationEventRepository eventRepo;
    private final NotificationDeliveryRepository deliveryRepo;
    private final NotificationSubscriptionRepository subscriptionRepo;
    private final WebhookEndpointRepository webhookRepo;
    private final UserRepository userRepo;

    /**
     * Mặc định 5s. Multi-instance về sau nên dùng Quartz cluster hoặc Postgres advisory lock.
     */
    @Scheduled(fixedDelayString = "${app.notification.dispatch.poll-ms:5000}",
               initialDelayString = "${app.notification.dispatch.initial-delay-ms:15000}")
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void dispatch() {
        List<NotificationEvent> batch = eventRepo.findPending(PageRequest.of(0, 100));
        if (batch.isEmpty()) return;
        log.debug("Dispatcher processing {} pending events", batch.size());
        for (NotificationEvent e : batch) {
            try {
                fanOut(e);
            } catch (Exception ex) {
                log.error("Dispatch failed for event {} type={}: {}",
                        e.getId(), e.getEventType(), ex.getMessage(), ex);
                markFailed(e.getId(), ex.getMessage());
            }
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void fanOut(NotificationEvent e) {
        // INBOX
        List<Long> inboxUsers = subscriptionRepo.findSubscribedUserIds(
                e.getEventType(), NotificationDelivery.Channel.INBOX);
        for (Long uid : new HashSet<>(inboxUsers)) {
            deliveryRepo.save(makeDelivery(e.getId(), uid, NotificationDelivery.Channel.INBOX, null));
        }

        // EMAIL — chỉ gửi nếu user có email + chưa bị disabled/locked
        List<Long> emailUsers = subscriptionRepo.findSubscribedUserIds(
                e.getEventType(), NotificationDelivery.Channel.EMAIL);
        Set<Long> uniqueEmailUsers = new HashSet<>(emailUsers);
        if (!uniqueEmailUsers.isEmpty()) {
            List<User> users = userRepo.findAllById(uniqueEmailUsers);
            for (User u : users) {
                if (u.getDeletedAt() != null) continue;
                if (u.getEmail() == null || u.getEmail().isBlank()) continue;
                deliveryRepo.save(makeDelivery(e.getId(), u.getId(),
                        NotificationDelivery.Channel.EMAIL, u.getEmail()));
            }
        }

        // WEBHOOK — system-level, không phụ thuộc user
        List<WebhookEndpoint> webhooks = webhookRepo.findByEnabledTrueAndDeletedAtIsNull();
        for (WebhookEndpoint w : webhooks) {
            if (!w.matches(e.getEventType())) continue;
            NotificationDelivery d = makeDelivery(e.getId(), null,
                    NotificationDelivery.Channel.WEBHOOK, w.getUrl());
            deliveryRepo.save(d);
        }

        eventRepo.markStatus(e.getId(), NotificationEvent.Status.DISPATCHED, null);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markFailed(Long eventId, String error) {
        eventRepo.markStatus(eventId, NotificationEvent.Status.FAILED, error);
    }

    private NotificationDelivery makeDelivery(Long eventId, Long userId,
                                              NotificationDelivery.Channel ch, String target) {
        NotificationDelivery d = new NotificationDelivery();
        d.setEventId(eventId);
        d.setUserId(userId);
        d.setChannel(ch);
        d.setTarget(target);
        d.setStatus(NotificationDelivery.Status.PENDING);
        d.setAttempts(0);
        d.setCreatedAt(Instant.now());
        return d;
    }
}
