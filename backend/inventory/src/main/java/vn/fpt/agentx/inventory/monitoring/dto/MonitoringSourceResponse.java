package vn.fpt.agentx.inventory.monitoring.dto;

import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;

import java.time.Instant;
import java.util.Map;

public record MonitoringSourceResponse(
        Long id,
        String code,
        String name,
        MonitoringSourceEntity.Type type,
        String baseUrl,
        Boolean hasAuthToken,
        String username,
        Boolean hasPassword,
        Integer timeoutMs,
        Boolean enabled,
        Integer pollIntervalSeconds,
        Map<String, Object> extraConfig,
        Instant lastPollAt,
        MonitoringSourceEntity.PollStatus lastPollStatus,
        String lastPollError
) {
    public static MonitoringSourceResponse from(MonitoringSourceEntity s) {
        return new MonitoringSourceResponse(
                s.getId(), s.getCode(), s.getName(), s.getType(), s.getBaseUrl(),
                s.getAuthToken() != null && !s.getAuthToken().isBlank(),
                s.getUsername(),
                s.getPasswordEnc() != null && !s.getPasswordEnc().isBlank(),
                s.getTimeoutMs(), s.getEnabled(), s.getPollIntervalSeconds(),
                s.getExtraConfig(), s.getLastPollAt(), s.getLastPollStatus(), s.getLastPollError());
    }
}
