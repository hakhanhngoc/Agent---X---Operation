package vn.fpt.agentx.inventory.monitoring.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CiMonitoringLinkRequest(
        @NotNull Long ciId,
        @NotNull Long sourceId,
        @NotBlank @Size(max = 255) String externalRef
) {}
