package vn.fpt.agentx.inventory.discovery.dto;

import vn.fpt.agentx.inventory.discovery.entity.DiscoverySession;

import java.time.Instant;
import java.util.Map;

public record SessionResponse(
        Long id,
        String name,
        DiscoverySession.ProbeType probeType,
        String targetScope,
        Long credentialId,
        DiscoverySession.Status status,
        Instant startedAt,
        Instant completedAt,
        Map<String, Object> summary,
        String errorMessage,
        Long triggeredBy,
        Instant createdAt
) {
    public static SessionResponse from(DiscoverySession s) {
        return new SessionResponse(
                s.getId(), s.getName(), s.getProbeType(), s.getTargetScope(),
                s.getCredentialId(), s.getStatus(), s.getStartedAt(), s.getCompletedAt(),
                s.getSummary(), s.getErrorMessage(), s.getTriggeredBy(), s.getCreatedAt());
    }
}
