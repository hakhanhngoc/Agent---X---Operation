package vn.fpt.agentx.inventory.monitoring.dto;

import vn.fpt.agentx.inventory.monitoring.entity.CiHealthSnapshot;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record CiHealthResponse(
        Long ciId,
        CiHealthSnapshot.Status overallStatus,
        CiHealthSnapshot.Severity overallSeverity,
        String summary,
        List<SourceHealth> perSource,
        Instant updatedAt
) {
    public record SourceHealth(
            Long sourceId,
            String sourceCode,
            String sourceName,
            String externalRef,
            CiHealthSnapshot.Status status,
            CiHealthSnapshot.Severity severity,
            String message,
            Map<String, Object> metrics,
            Instant polledAt,
            Instant lastChangedAt
    ) {}
}
