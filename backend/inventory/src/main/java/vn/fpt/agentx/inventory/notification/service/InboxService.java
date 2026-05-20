package vn.fpt.agentx.inventory.notification.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.notification.dto.InboxItemResponse;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;
import vn.fpt.agentx.inventory.notification.repository.NotificationDeliveryRepository;
import vn.fpt.agentx.inventory.notification.repository.NotificationEventRepository;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class InboxService {

    private final NotificationDeliveryRepository deliveryRepo;
    private final NotificationEventRepository eventRepo;
    private final NotificationTemplateService templates;

    @Transactional(readOnly = true)
    public Page<InboxItemResponse> list(Long userId, Pageable pageable, String locale) {
        Page<NotificationDelivery> page = deliveryRepo.findByUserIdAndChannelOrderByCreatedAtDesc(
                userId, NotificationDelivery.Channel.INBOX, pageable);
        if (page.isEmpty()) return page.map(d -> null);

        List<Long> eventIds = page.getContent().stream().map(NotificationDelivery::getEventId).toList();
        Map<Long, NotificationEvent> eventMap = new HashMap<>();
        eventRepo.findAllById(eventIds).forEach(e -> eventMap.put(e.getId(), e));

        return page.map(d -> {
            NotificationEvent e = eventMap.get(d.getEventId());
            if (e == null) return null;
            NotificationTemplateService.Rendered r = templates.render(e,
                    NotificationDelivery.Channel.INBOX, locale);
            return InboxItemResponse.from(d, e, r.subject(), r.body());
        });
    }

    @Transactional(readOnly = true)
    public long unreadCount(Long userId) {
        return deliveryRepo.countByUserIdAndChannelAndStatusInAndReadAtIsNull(
                userId, NotificationDelivery.Channel.INBOX,
                List.of(NotificationDelivery.Status.PENDING, NotificationDelivery.Status.SENT));
    }

    @Transactional
    public void markRead(Long deliveryId, Long userId) {
        int n = deliveryRepo.markRead(deliveryId, userId, Instant.now());
        if (n == 0) {
            throw ResourceNotFoundException.byId("inbox", deliveryId);
        }
    }

    @Transactional
    public int markAllRead(Long userId) {
        return deliveryRepo.markAllReadForUser(userId, Instant.now());
    }
}
