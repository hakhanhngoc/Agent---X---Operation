package vn.fpt.agentx.inventory.itsm.dto;

import vn.fpt.agentx.inventory.itsm.entity.CiTicketLink;

import java.time.Instant;

public record TicketResponse(
        Long id,
        Long ciId,
        Long configId,
        String configCode,
        String externalId,
        String externalUrl,
        String title,
        String status,
        CiTicketLink.StatusCategory statusCategory,
        String priority,
        String assignee,
        String reporter,
        String issueType,
        Instant openedAt,
        Instant closedAt,
        Instant lastSyncedAt
) {
    public static TicketResponse from(CiTicketLink l, String configCode) {
        return new TicketResponse(
                l.getId(), l.getCiId(), l.getConfigId(), configCode,
                l.getExternalId(), l.getExternalUrl(), l.getTitle(),
                l.getStatus(), l.getStatusCategory(), l.getPriority(),
                l.getAssignee(), l.getReporter(), l.getIssueType(),
                l.getOpenedAt(), l.getClosedAt(), l.getLastSyncedAt());
    }
}
