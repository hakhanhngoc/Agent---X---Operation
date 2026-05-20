package vn.fpt.agentx.inventory.notification.dto;

import vn.fpt.agentx.inventory.notification.entity.WebhookEndpoint;

import java.time.Instant;

public record WebhookResponse(
        Long id,
        String name,
        String url,
        Boolean hasSecret,
        String eventTypes,
        Boolean enabled,
        Instant createdAt,
        Instant updatedAt
) {
    public static WebhookResponse from(WebhookEndpoint w) {
        return new WebhookResponse(
                w.getId(), w.getName(), w.getUrl(),
                w.getSecret() != null && !w.getSecret().isBlank(),
                w.getEventTypes(), w.getEnabled(), w.getCreatedAt(), w.getUpdatedAt());
    }
}
