package vn.fpt.agentx.inventory.importexport.database;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;
import org.springframework.web.multipart.MultipartFile;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.common.audit.AuditAction;
import vn.fpt.agentx.common.audit.Audited;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiDatabase;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.ResourceType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;
import vn.fpt.agentx.inventory.importexport.common.ImportError;
import vn.fpt.agentx.inventory.importexport.common.ImportResult;
import vn.fpt.agentx.inventory.importexport.common.RowData;
import vn.fpt.agentx.inventory.importexport.job.ImportJob;
import vn.fpt.agentx.inventory.importexport.job.ImportJobService;
import vn.fpt.agentx.inventory.repository.CiDatabaseRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.service.TagService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class DatabaseImportService {

    private static final int MAX_ROWS = 10_000;
    private static final long MAX_FILE_SIZE = 10L * 1024 * 1024;

    private final CiDatabaseRepository repo;
    private final CiRepository ciRepo;
    private final UserRepository userRepo;
    private final TagService tagService;
    private final ImportJobService jobService;

    @Audited(action = AuditAction.IMPORT, entityType = "ci_database", entityId = "#result.jobId")
    @Transactional
    public ImportResult importFile(MultipartFile file, Long userId) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("import.error.invalid_format");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new BusinessException("import.error.file_too_large", MAX_FILE_SIZE / 1024 / 1024);
        }

        var parsed = ExcelReader.parse(file, DatabaseExcelSchema.COLUMNS);
        List<ImportError> errors = new ArrayList<>(parsed.errors());
        List<RowData> rows = parsed.rows();

        if (rows.size() > MAX_ROWS) {
            throw new BusinessException("import.error.too_many_rows", MAX_ROWS);
        }

        Map<String, Long> emailToUserId = validateBusiness(rows, errors);

        if (!errors.isEmpty()) {
            ImportJob saved = jobService.saveFailed(
                    ResourceType.DATABASE, file.getOriginalFilename(), file.getSize(),
                    rows.size(), errors, userId);
            return new ImportResult(saved.getId(), ResourceType.DATABASE,
                    ImportResult.Status.FAILED, rows.size(), 0, errors.size(), errors);
        }

        try {
            for (RowData row : rows) {
                repo.save(buildEntity(row, emailToUserId));
            }
            ImportJob job = jobService.saveSuccess(
                    ResourceType.DATABASE, file.getOriginalFilename(), file.getSize(),
                    rows.size(), userId);
            return new ImportResult(job.getId(), ResourceType.DATABASE,
                    ImportResult.Status.SUCCESS, rows.size(), rows.size(), 0, List.of());
        } catch (DataIntegrityViolationException e) {
            log.warn("Database import constraint violation — rolling back batch", e);
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            List<ImportError> dbErrors = List.of(ImportError.row(0, "import.error.constraint_violation"));
            ImportJob failed = jobService.saveFailed(
                    ResourceType.DATABASE, file.getOriginalFilename(), file.getSize(),
                    rows.size(), dbErrors, userId);
            return new ImportResult(failed.getId(), ResourceType.DATABASE,
                    ImportResult.Status.FAILED, rows.size(), 0, 1, dbErrors);
        }
    }

    private Map<String, Long> validateBusiness(List<RowData> rows, List<ImportError> errors) {
        Set<String> codesInFile = new HashSet<>();
        for (RowData r : rows) {
            String code = r.getString("code");
            if (code != null && !codesInFile.add(code)) {
                errors.add(ImportError.of(r.rowNum(), "code", "ci.error.code_duplicate_in_file", code));
            }
        }
        Set<String> dbDuplicates = new HashSet<>();
        codesInFile.forEach(code -> {
            if (ciRepo.existsByCodeAndDeletedAtIsNull(code)) dbDuplicates.add(code);
        });
        for (RowData r : rows) {
            String code = r.getString("code");
            if (code != null && dbDuplicates.contains(code)) {
                errors.add(ImportError.of(r.rowNum(), "code", "ci.error.code_duplicate", code));
            }
        }

        Set<String> emails = new HashSet<>();
        for (RowData r : rows) {
            if (r.getString("technicalOwnerEmail") != null) emails.add(r.getString("technicalOwnerEmail"));
            if (r.getString("businessOwnerEmail") != null) emails.add(r.getString("businessOwnerEmail"));
        }
        Map<String, Long> emailToUserId = new HashMap<>();
        emails.forEach(e -> userRepo.findByEmailIgnoreCaseAndDeletedAtIsNull(e)
                .ifPresent(u -> emailToUserId.put(e.toLowerCase(), u.getId())));
        for (RowData r : rows) {
            String te = r.getString("technicalOwnerEmail");
            if (te != null && !emailToUserId.containsKey(te.toLowerCase())) {
                errors.add(ImportError.of(r.rowNum(), "technicalOwnerEmail", "error.not_found.user_by_email", te));
            }
            String be = r.getString("businessOwnerEmail");
            if (be != null && !emailToUserId.containsKey(be.toLowerCase())) {
                errors.add(ImportError.of(r.rowNum(), "businessOwnerEmail", "error.not_found.user_by_email", be));
            }
        }
        return emailToUserId;
    }

    private CiDatabase buildEntity(RowData row, Map<String, Long> emailMap) {
        CiDatabase d = new CiDatabase();
        d.setCode(row.getString("code"));
        d.setName(row.getString("name"));
        d.setDescription(row.getString("description"));
        d.setStatus(parseEnum(row.getString("status"), CiStatus.class, CiStatus.PLANNED));
        d.setEnvironment(parseEnum(row.getString("environment"), Environment.class, null));
        d.setBusinessCriticality(parseEnum(row.getString("businessCriticality"), BusinessCriticality.class, null));
        d.setTechnicalOwnerId(resolveOwner(row.getString("technicalOwnerEmail"), emailMap));
        d.setBusinessOwnerId(resolveOwner(row.getString("businessOwnerEmail"), emailMap));
        d.setVendor(row.getString("vendor"));
        d.setVendorContact(row.getString("vendorContact"));
        d.setGoLiveDate((LocalDate) row.values().get("goLiveDate"));
        d.setWarrantyExpiryDate((LocalDate) row.values().get("warrantyExpiryDate"));
        if (row.values().get("costMonthly") instanceof BigDecimal cm) d.setCostMonthly(cm);
        d.setExtraAttributes(new HashMap<>());

        @SuppressWarnings("unchecked")
        Set<String> tagNames = (Set<String>) row.values().get("tags");
        if (tagNames != null && !tagNames.isEmpty()) d.setTags(tagService.resolveOrCreate(tagNames));

        d.setDbName(row.getString("dbName"));
        d.setInstanceName(row.getString("instanceName"));
        d.setEngine(row.getString("engine"));
        d.setEngineVersion(row.getString("engineVersion"));
        d.setEdition(row.getString("edition"));
        d.setHost(row.getString("host"));
        d.setPort((Integer) row.values().get("port"));
        d.setDeploymentModel(row.getString("deploymentModel"));
        d.setStorageEngine(row.getString("storageEngine"));
        if (row.values().get("currentSizeGb") instanceof BigDecimal cs) d.setCurrentSizeGb(cs);
        if (row.values().get("maxSizeGb") instanceof BigDecimal ms) d.setMaxSizeGb(ms);
        d.setAuthMethod(row.getString("authMethod"));
        d.setConnectionStringTemplate(row.getString("connectionStringTemplate"));
        d.setEncryptionAtRest(Boolean.TRUE.equals(row.values().get("encryptionAtRest")));
        d.setEncryptionInTransit(Boolean.TRUE.equals(row.values().get("encryptionInTransit")));
        d.setBackupSchedule(row.getString("backupSchedule"));
        d.setRetentionDays((Integer) row.values().get("retentionDays"));
        d.setRpoMinutes((Integer) row.values().get("rpoMinutes"));
        d.setRtoMinutes((Integer) row.values().get("rtoMinutes"));
        return d;
    }

    private static <E extends Enum<E>> E parseEnum(String value, Class<E> type, E def) {
        if (value == null) return def;
        try { return Enum.valueOf(type, value); } catch (IllegalArgumentException e) { return def; }
    }

    private static Long resolveOwner(String email, Map<String, Long> map) {
        return email == null ? null : map.get(email.toLowerCase());
    }
}
