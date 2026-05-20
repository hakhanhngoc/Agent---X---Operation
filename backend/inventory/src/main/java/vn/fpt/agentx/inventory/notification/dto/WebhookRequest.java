package vn.fpt.agentx.inventory.notification.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record WebhookRequest(
        @NotBlank @Size(max = 128) String name,
        @NotBlank @Size(max = 1024) String url,
        @Size(max = 255) String secret,
        @NotBlank String eventTypes,
        Boolean enabled
) {}
