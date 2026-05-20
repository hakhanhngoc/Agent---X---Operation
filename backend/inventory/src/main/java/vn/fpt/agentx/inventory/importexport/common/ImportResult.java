package vn.fpt.agentx.inventory.importexport.common;

import java.util.List;

public record ImportResult(
        Long jobId,
        String resourceType,
        Status status,
        int totalRows,
        int successCount,
        int errorCount,
        List<ImportError> errors
) {
    public enum Status { SUCCESS, FAILED }

    public boolean failed() {
        return status == Status.FAILED;
    }
}
