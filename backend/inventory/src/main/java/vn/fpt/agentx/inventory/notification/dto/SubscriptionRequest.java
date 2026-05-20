package vn.fpt.agentx.inventory.notification.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;

public record SubscriptionRequest(
        @NotBlank @Size(max = 64) String eventType,
        @NotNull NotificationDelivery.Channel channel,
        @NotNull Boolean enabled
) {}
