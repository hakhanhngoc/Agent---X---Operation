package vn.fpt.agentx.inventory.monitoring.dto;

import jakarta.validation.constraints.*;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;

import java.util.Map;

public record MonitoringSourceRequest(
        @NotBlank @Size(max = 64) String code,
        @NotBlank @Size(max = 255) String name,
        @NotNull MonitoringSourceEntity.Type type,
        @NotBlank @Size(max = 512) String baseUrl,
        @Size(max = 512) String authToken,
        @Size(max = 128) String username,
        @Size(max = 512) String password,
        @Min(500) @Max(60000) Integer timeoutMs,
        Boolean enabled,
        @Min(10) @Max(3600) Integer pollIntervalSeconds,
        Map<String, Object> extraConfig
) {}
