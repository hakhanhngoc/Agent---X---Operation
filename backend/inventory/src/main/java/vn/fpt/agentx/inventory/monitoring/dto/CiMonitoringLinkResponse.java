package vn.fpt.agentx.inventory.monitoring.dto;

import vn.fpt.agentx.inventory.monitoring.entity.CiMonitoringLink;

import java.time.Instant;

public record CiMonitoringLinkResponse(
        Long id,
        Long ciId,
        Long sourceId,
        String sourceCode,
        String sourceName,
        String externalRef,
        Boolean autoMatched,
        Boolean enabled,
        Instant createdAt
) {
    public static CiMonitoringLinkResponse from(CiMonitoringLink l, String code, String name) {
        return new CiMonitoringLinkResponse(
                l.getId(), l.getCiId(), l.getSourceId(), code, name,
                l.getExternalRef(), l.getAutoMatched(), l.getEnabled(), l.getCreatedAt());
    }
}
