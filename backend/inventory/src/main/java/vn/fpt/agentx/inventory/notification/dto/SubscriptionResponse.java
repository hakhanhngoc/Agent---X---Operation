package vn.fpt.agentx.inventory.notification.dto;

import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationSubscription;

public record SubscriptionResponse(
        Long id,
        String eventType,
        NotificationDelivery.Channel channel,
        Boolean enabled
) {
    public static SubscriptionResponse from(NotificationSubscription s) {
        return new SubscriptionResponse(s.getId(), s.getEventType(), s.getChannel(), s.getEnabled());
    }
}
