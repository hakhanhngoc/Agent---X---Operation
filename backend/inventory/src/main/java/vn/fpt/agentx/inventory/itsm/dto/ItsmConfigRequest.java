package vn.fpt.agentx.inventory.itsm.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.itsm.entity.ItsmConfig;

import java.util.Map;

public record ItsmConfigRequest(
        @NotBlank @Size(max = 64) String code,
        @NotBlank @Size(max = 255) String name,
        @NotNull ItsmConfig.System system,
        @NotBlank @Size(max = 512) String baseUrl,
        @Size(max = 2048) String authToken,
        @Size(max = 255) String username,
        @Size(max = 512) String password,
        @Size(max = 64) String projectKey,
        @Size(max = 64) String defaultIssueType,
        @Size(max = 255) String webhookSecret,
        Map<String, Object> fieldMapping,
        Boolean enabled
) {}
