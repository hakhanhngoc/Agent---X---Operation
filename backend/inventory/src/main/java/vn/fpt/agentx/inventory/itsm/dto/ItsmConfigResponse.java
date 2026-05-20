package vn.fpt.agentx.inventory.itsm.dto;

import vn.fpt.agentx.inventory.itsm.entity.ItsmConfig;

import java.time.Instant;
import java.util.Map;

public record ItsmConfigResponse(
        Long id,
        String code,
        String name,
        ItsmConfig.System system,
        String baseUrl,
        Boolean hasAuthToken,
        String username,
        Boolean hasPassword,
        String projectKey,
        String defaultIssueType,
        Boolean hasWebhookSecret,
        Map<String, Object> fieldMapping,
        Boolean enabled,
        Instant lastTestAt,
        ItsmConfig.TestStatus lastTestStatus,
        String lastTestError
) {
    public static ItsmConfigResponse from(ItsmConfig c) {
        return new ItsmConfigResponse(
                c.getId(), c.getCode(), c.getName(), c.getSystem(), c.getBaseUrl(),
                c.getAuthToken() != null && !c.getAuthToken().isBlank(),
                c.getUsername(),
                c.getPasswordEnc() != null && !c.getPasswordEnc().isBlank(),
                c.getProjectKey(), c.getDefaultIssueType(),
                c.getWebhookSecret() != null && !c.getWebhookSecret().isBlank(),
                c.getFieldMapping(), c.getEnabled(),
                c.getLastTestAt(), c.getLastTestStatus(), c.getLastTestError());
    }
}
