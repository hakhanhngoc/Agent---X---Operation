package vn.fpt.agentx.inventory.rca.dto;

import vn.fpt.agentx.inventory.rca.entity.IncidentSuspect;

import java.time.Instant;

public record IncidentSuspectResponse(
        Long id,
        Long incidentId,
        Long ciId,
        String ciCode,
        String ciName,
        String ciResourceType,
        Integer score,
        Integer depth,
        String reason,
        String ruleCode,
        Long runbookId,
        Instant createdAt
) {
    public static IncidentSuspectResponse from(IncidentSuspect s,
                                                String ciCode, String ciName, String ciResourceType) {
        return new IncidentSuspectResponse(
                s.getId(), s.getIncidentId(), s.getCiId(),
                ciCode, ciName, ciResourceType,
                s.getScore(), s.getDepth(), s.getReason(),
                s.getRuleCode(), s.getRunbookId(), s.getCreatedAt());
    }
}
