package vn.fpt.agentx.inventory.notification.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.inventory.notification.dto.SubscriptionRequest;
import vn.fpt.agentx.inventory.notification.dto.SubscriptionResponse;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationSubscription;
import vn.fpt.agentx.inventory.notification.repository.NotificationSubscriptionRepository;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class SubscriptionService {

    private final NotificationSubscriptionRepository repo;

    @Transactional(readOnly = true)
    public List<SubscriptionResponse> listForUser(Long userId) {
        return repo.findByUserId(userId).stream().map(SubscriptionResponse::from).toList();
    }

    @Transactional
    public SubscriptionResponse upsert(Long userId, SubscriptionRequest req) {
        NotificationSubscription s = repo.findByUserIdAndEventTypeAndChannel(
                        userId, req.eventType(), req.channel())
                .orElseGet(() -> {
                    NotificationSubscription n = new NotificationSubscription();
                    n.setUserId(userId);
                    n.setEventType(req.eventType());
                    n.setChannel(req.channel());
                    n.setCreatedAt(Instant.now());
                    return n;
                });
        s.setEnabled(req.enabled());
        s.setUpdatedAt(Instant.now());
        return SubscriptionResponse.from(repo.save(s));
    }

    /**
     * Khi tạo user mới — gán mặc định: INBOX = '*'.
     */
    @Transactional
    public void seedDefaults(Long userId) {
        NotificationSubscription s = new NotificationSubscription();
        s.setUserId(userId);
        s.setEventType("*");
        s.setChannel(NotificationDelivery.Channel.INBOX);
        s.setEnabled(true);
        repo.save(s);
    }
}
