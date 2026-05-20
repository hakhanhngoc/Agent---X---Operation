package vn.fpt.agentx.inventory.importexport.job;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record ImportJobResponse(
        Long id,
        String resourceType,
        String fileName,
        Long fileSizeBytes,
        Integer totalRows,
        String status,
        int errorCount,
        List<Map<String, Object>> errorReport,
        Instant startedAt,
        Instant finishedAt,
        Long userId
) {
    public static ImportJobResponse from(ImportJob j) {
        return new ImportJobResponse(
                j.getId(),
                j.getResourceType(),
                j.getFileName(),
                j.getFileSizeBytes(),
                j.getTotalRows(),
                j.getStatus().name(),
                j.getErrorCount(),
                j.getErrorReport(),
                j.getStartedAt(),
                j.getFinishedAt(),
                j.getUserId()
        );
    }
}
