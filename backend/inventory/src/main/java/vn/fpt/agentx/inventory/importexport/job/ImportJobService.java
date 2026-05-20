package vn.fpt.agentx.inventory.importexport.job;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.importexport.common.ImportError;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ImportJobService {

    private final ImportJobRepository repo;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public ImportJob saveFailed(String resourceType, String fileName, long fileSize,
                                 int totalRows, List<ImportError> errors, Long userId) {
        ImportJob job = ImportJob.builder()
                .resourceType(resourceType)
                .fileName(fileName)
                .fileSizeBytes(fileSize)
                .totalRows(totalRows)
                .status(ImportJob.Status.FAILED)
                .errorCount(errors.size())
                .errorReport(toJsonList(errors))
                .userId(userId)
                .finishedAt(Instant.now())
                .build();
        return repo.save(job);
    }

    @Transactional
    public ImportJob saveSuccess(String resourceType, String fileName, long fileSize,
                                  int totalRows, Long userId) {
        ImportJob job = ImportJob.builder()
                .resourceType(resourceType)
                .fileName(fileName)
                .fileSizeBytes(fileSize)
                .totalRows(totalRows)
                .status(ImportJob.Status.SUCCESS)
                .errorCount(0)
                .userId(userId)
                .finishedAt(Instant.now())
                .build();
        return repo.save(job);
    }

    @Transactional(readOnly = true)
    public ImportJob getById(Long id) {
        return repo.findById(id).orElseThrow(() -> ResourceNotFoundException.byId("importJob", id));
    }

    private List<Map<String, Object>> toJsonList(List<ImportError> errors) {
        return errors.stream().map(e -> {
            Map<String, Object> m = new HashMap<>();
            m.put("rowNum", e.rowNum());
            m.put("column", e.column());
            m.put("messageKey", e.messageKey());
            m.put("args", e.args());
            return m;
        }).toList();
    }
}
