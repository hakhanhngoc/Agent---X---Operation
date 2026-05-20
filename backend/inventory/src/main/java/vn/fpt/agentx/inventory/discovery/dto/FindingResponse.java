package vn.fpt.agentx.inventory.discovery.dto;

import vn.fpt.agentx.inventory.discovery.entity.DiscoveryFinding;

import java.time.Instant;
import java.util.Map;

public record FindingResponse(
        Long id,
        Long sessionId,
        DiscoveryFinding.FindingType findingType,
        String hostname,
        String fqdn,
        String ip,
        String mac,
        String serialNumber,
        String vendor,
        String model,
        Map<String, Object> fingerprint,
        DiscoveryFinding.MatchStatus matchStatus,
        Long matchedCiId,
        String matchReason,
        Boolean applied,
        Instant appliedAt,
        Long appliedBy,
        DiscoveryFinding.ApplyAction applyAction,
        Instant createdAt
) {
    public static FindingResponse from(DiscoveryFinding f) {
        return new FindingResponse(
                f.getId(), f.getSessionId(), f.getFindingType(),
                f.getHostname(), f.getFqdn(), f.getIp(), f.getMac(),
                f.getSerialNumber(), f.getVendor(), f.getModel(), f.getFingerprint(),
                f.getMatchStatus(), f.getMatchedCiId(), f.getMatchReason(),
                f.getApplied(), f.getAppliedAt(), f.getAppliedBy(),
                f.getApplyAction(), f.getCreatedAt());
    }
}
