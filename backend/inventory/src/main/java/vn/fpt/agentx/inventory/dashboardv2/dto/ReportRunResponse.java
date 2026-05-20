package vn.fpt.agentx.inventory.dashboardv2.dto;

import vn.fpt.agentx.inventory.dashboardv2.entity.ReportRun;

import java.time.Instant;
import java.util.Map;

public record ReportRunResponse(
        Long id,
        String templateCode,
        String name,
        Map<String, Object> parameters,
        ReportRun.Status status,
        Instant startedAt,
        Instant completedAt,
        String fileUrl,
        Integer rowsCount,
        Long triggeredBy,
        String errorMessage,
        Instant createdAt
) {
    public static ReportRunResponse from(ReportRun r) {
        return new ReportRunResponse(
                r.getId(), r.getTemplateCode(), r.getName(), r.getParameters(),
                r.getStatus(), r.getStartedAt(), r.getCompletedAt(),
                r.getFileUrl(), r.getRowsCount(), r.getTriggeredBy(),
                r.getErrorMessage(), r.getCreatedAt());
    }
}
