package vn.fpt.agentx.inventory.notification.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;
import vn.fpt.agentx.inventory.notification.repository.NotificationDeliveryRepository;
import vn.fpt.agentx.inventory.notification.repository.NotificationEventRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Poll {@link NotificationDelivery} PENDING/FAILED và gọi sender tương ứng.
 *
 * Retry policy: backoff 1m / 5m / 30m / 2h / 12h. Sau 5 lần fail → giữ FAILED + dừng retry.
 * Chỉ retry channel EMAIL + WEBHOOK; INBOX không cần (lưu DB là xong).
 */
@Service
@Slf4j
public class NotificationDeliveryRunner {

    private static final int MAX_ATTEMPTS = 5;
    private static final long[] BACKOFF_SECONDS = {60, 300, 1800, 7200, 43200};

    private final NotificationDeliveryRepository deliveryRepo;
    private final NotificationEventRepository eventRepo;
    private final Map<NotificationDelivery.Channel, DeliverySender> senders;

    public NotificationDeliveryRunner(NotificationDeliveryRepository deliveryRepo,
                                       NotificationEventRepository eventRepo,
                                       List<DeliverySender> senderList) {
        this.deliveryRepo = deliveryRepo;
        this.eventRepo = eventRepo;
        Map<NotificationDelivery.Channel, DeliverySender> m = new EnumMap<>(NotificationDelivery.Channel.class);
        for (DeliverySender s : senderList) m.put(s.channel(), s);
        this.senders = m;
        log.info("NotificationDeliveryRunner registered channels: {}", m.keySet());
    }

    @Scheduled(fixedDelayString = "${app.notification.delivery.poll-ms:10000}",
               initialDelayString = "${app.notification.delivery.initial-delay-ms:20000}")
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void run() {
        List<NotificationDelivery> batch = deliveryRepo.findRetryable(
                Instant.now(), PageRequest.of(0, 50));
        if (batch.isEmpty()) return;
        log.debug("DeliveryRunner processing {} pending/failed", batch.size());
        for (NotificationDelivery d : batch) {
            DeliverySender s = senders.get(d.getChannel());
            if (s == null) {
                log.warn("No sender for channel {}, skipping delivery {}", d.getChannel(), d.getId());
                continue;
            }
            attempt(d, s);
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void attempt(NotificationDelivery d, DeliverySender sender) {
        NotificationEvent event = eventRepo.findById(d.getEventId()).orElse(null);
        if (event == null) {
            d.setStatus(NotificationDelivery.Status.FAILED);
            d.setLastError("event missing");
            deliveryRepo.save(d);
            return;
        }
        try {
            d.setAttempts(d.getAttempts() + 1);
            sender.send(event, d);
            d.setStatus(NotificationDelivery.Status.SENT);
            d.setSentAt(Instant.now());
            d.setNextRetryAt(null);
            d.setLastError(null);
            deliveryRepo.save(d);
        } catch (Exception ex) {
            d.setLastError(ex.getMessage());
            if (d.getAttempts() >= MAX_ATTEMPTS) {
                d.setStatus(NotificationDelivery.Status.FAILED);
                d.setNextRetryAt(null);
                log.warn("Delivery {} channel={} exceeded {} attempts: {}",
                        d.getId(), d.getChannel(), MAX_ATTEMPTS, ex.getMessage());
            } else {
                d.setStatus(NotificationDelivery.Status.PENDING);
                long backoff = BACKOFF_SECONDS[Math.min(d.getAttempts() - 1, BACKOFF_SECONDS.length - 1)];
                d.setNextRetryAt(Instant.now().plus(Duration.ofSeconds(backoff)));
                log.info("Delivery {} channel={} attempt {} failed, retry in {}s: {}",
                        d.getId(), d.getChannel(), d.getAttempts(), backoff, ex.getMessage());
            }
            deliveryRepo.save(d);
        }
    }
}
