package vn.fpt.agentx.inventory.rca.dto;

import vn.fpt.agentx.inventory.rca.entity.IncidentEvent;

import java.time.Instant;
import java.util.Map;

public record IncidentEventResponse(
        Long id,
        Long incidentId,
        IncidentEvent.EventType type,
        String message,
        Map<String, Object> metadata,
        Instant occurredAt,
        Long occurredBy
) {
    public static IncidentEventResponse from(IncidentEvent e) {
        return new IncidentEventResponse(
                e.getId(), e.getIncidentId(), e.getType(),
                e.getMessage(), e.getMetadata(),
                e.getOccurredAt(), e.getOccurredBy());
    }
}
