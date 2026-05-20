package vn.fpt.agentx.inventory.rca.dto;

import vn.fpt.agentx.inventory.rca.entity.Incident;

import java.time.Instant;

public record IncidentResponse(
        Long id,
        String code,
        String title,
        String description,
        Incident.Severity severity,
        Incident.Status status,
        Incident.Source source,
        String sourceRef,
        Long ciId,
        Instant openedAt,
        Long openedBy,
        Instant closedAt,
        Long closedBy,
        String resolution
) {
    public static IncidentResponse from(Incident i) {
        return new IncidentResponse(
                i.getId(), i.getCode(), i.getTitle(), i.getDescription(),
                i.getSeverity(), i.getStatus(), i.getSource(), i.getSourceRef(),
                i.getCiId(), i.getOpenedAt(), i.getOpenedBy(),
                i.getClosedAt(), i.getClosedBy(), i.getResolution());
    }
}
