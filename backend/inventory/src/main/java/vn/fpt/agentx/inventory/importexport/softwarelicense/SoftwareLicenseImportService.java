package vn.fpt.agentx.inventory.importexport.softwarelicense;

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
import vn.fpt.agentx.inventory.entity.*;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;
import vn.fpt.agentx.inventory.importexport.common.ImportError;
import vn.fpt.agentx.inventory.importexport.common.ImportResult;
import vn.fpt.agentx.inventory.importexport.common.RowData;
import vn.fpt.agentx.inventory.importexport.job.ImportJob;
import vn.fpt.agentx.inventory.importexport.job.ImportJobService;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiSoftwareLicenseRepository;
import vn.fpt.agentx.inventory.service.TagService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class SoftwareLicenseImportService {

    private static final int MAX_ROWS = 10_000;
    private static final long MAX_FILE_SIZE = 10L * 1024 * 1024;

    private final CiSoftwareLicenseRepository repo;
    private final CiRepository ciRepo;
    private final UserRepository userRepo;
    private final TagService tagService;
    private final ImportJobService jobService;

    @Audited(action = AuditAction.IMPORT, entityType = "ci_software_license", entityId = "#result.jobId")
    @Transactional
    public ImportResult importFile(MultipartFile file, Long userId) {
        if (file == null || file.isEmpty()) throw new BusinessException("import.error.invalid_format");
        if (file.getSize() > MAX_FILE_SIZE)
            throw new BusinessException("import.error.file_too_large", MAX_FILE_SIZE / 1024 / 1024);

        var parsed = ExcelReader.parse(file, SoftwareLicenseExcelSchema.COLUMNS);
        List<ImportError> errors = new ArrayList<>(parsed.errors());
        List<RowData> rows = parsed.rows();
        if (rows.size() > MAX_ROWS) throw new BusinessException("import.error.too_many_rows", MAX_ROWS);

        Map<String, Long> emailMap = validateBusiness(rows, errors);
        if (!errors.isEmpty()) {
            ImportJob saved = jobService.saveFailed(ResourceType.SOFTWARE_LICENSE, file.getOriginalFilename(),
                    file.getSize(), rows.size(), errors, userId);
            return new ImportResult(saved.getId(), ResourceType.SOFTWARE_LICENSE,
                    ImportResult.Status.FAILED, rows.size(), 0, errors.size(), errors);
        }

        try {
            for (RowData row : rows) repo.save(buildEntity(row, emailMap));
            ImportJob job = jobService.saveSuccess(ResourceType.SOFTWARE_LICENSE, file.getOriginalFilename(),
                    file.getSize(), rows.size(), userId);
            return new ImportResult(job.getId(), ResourceType.SOFTWARE_LICENSE,
                    ImportResult.Status.SUCCESS, rows.size(), rows.size(), 0, List.of());
        } catch (DataIntegrityViolationException e) {
            log.warn("Software license import constraint violation — rolling back", e);
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            List<ImportError> dbErr = List.of(ImportError.row(0, "import.error.constraint_violation"));
            ImportJob failed = jobService.saveFailed(ResourceType.SOFTWARE_LICENSE, file.getOriginalFilename(),
                    file.getSize(), rows.size(), dbErr, userId);
            return new ImportResult(failed.getId(), ResourceType.SOFTWARE_LICENSE,
                    ImportResult.Status.FAILED, rows.size(), 0, 1, dbErr);
        }
    }

    private Map<String, Long> validateBusiness(List<RowData> rows, List<ImportError> errors) {
        Set<String> codesInFile = new HashSet<>();
        for (RowData r : rows) {
            String code = r.getString("code");
            if (code != null && !codesInFile.add(code))
                errors.add(ImportError.of(r.rowNum(), "code", "ci.error.code_duplicate_in_file", code));
        }
        Set<String> dbDup = new HashSet<>();
        codesInFile.forEach(c -> { if (ciRepo.existsByCodeAndDeletedAtIsNull(c)) dbDup.add(c); });
        for (RowData r : rows) {
            String code = r.getString("code");
            if (code != null && dbDup.contains(code))
                errors.add(ImportError.of(r.rowNum(), "code", "ci.error.code_duplicate", code));
        }
        Set<String> emails = new HashSet<>();
        for (RowData r : rows) {
            if (r.getString("technicalOwnerEmail") != null) emails.add(r.getString("technicalOwnerEmail"));
            if (r.getString("businessOwnerEmail") != null) emails.add(r.getString("businessOwnerEmail"));
        }
        Map<String, Long> map = new HashMap<>();
        emails.forEach(e -> userRepo.findByEmailIgnoreCaseAndDeletedAtIsNull(e)
                .ifPresent(u -> map.put(e.toLowerCase(), u.getId())));
        for (RowData r : rows) {
            String te = r.getString("technicalOwnerEmail");
            if (te != null && !map.containsKey(te.toLowerCase()))
                errors.add(ImportError.of(r.rowNum(), "technicalOwnerEmail", "error.not_found.user_by_email", te));
            String be = r.getString("businessOwnerEmail");
            if (be != null && !map.containsKey(be.toLowerCase()))
                errors.add(ImportError.of(r.rowNum(), "businessOwnerEmail", "error.not_found.user_by_email", be));
        }
        return map;
    }

    private CiSoftwareLicense buildEntity(RowData row, Map<String, Long> emailMap) {
        CiSoftwareLicense e = new CiSoftwareLicense();
        e.setCode(row.getString("code"));
        e.setName(row.getString("name"));
        e.setDescription(row.getString("description"));
        e.setStatus(parseEnum(row.getString("status"), CiStatus.class, CiStatus.PLANNED));
        e.setEnvironment(parseEnum(row.getString("environment"), Environment.class, null));
        e.setBusinessCriticality(parseEnum(row.getString("businessCriticality"), BusinessCriticality.class, null));
        e.setTechnicalOwnerId(resolveOwner(row.getString("technicalOwnerEmail"), emailMap));
        e.setBusinessOwnerId(resolveOwner(row.getString("businessOwnerEmail"), emailMap));
        e.setVendor(row.getString("vendor"));
        e.setVendorContact(row.getString("vendorContact"));
        e.setGoLiveDate((LocalDate) row.values().get("goLiveDate"));
        e.setWarrantyExpiryDate((LocalDate) row.values().get("warrantyExpiryDate"));
        if (row.values().get("costMonthly") instanceof BigDecimal cm) e.setCostMonthly(cm);
        e.setExtraAttributes(new HashMap<>());

        @SuppressWarnings("unchecked")
        Set<String> tagNames = (Set<String>) row.values().get("tags");
        if (tagNames != null && !tagNames.isEmpty()) e.setTags(tagService.resolveOrCreate(tagNames));

        e.setProduct(row.getString("product"));
        e.setLicenseType(row.getString("licenseType"));
        e.setLicenseKey(row.getString("licenseKey"));
        e.setPublisher(row.getString("publisher"));
        e.setSeatsTotal((Integer) row.values().get("seatsTotal"));
        e.setSeatsUsed((Integer) row.values().get("seatsUsed"));
        e.setPurchaseDate((LocalDate) row.values().get("purchaseDate"));
        e.setActivationDate((LocalDate) row.values().get("activationDate"));
        e.setExpiryDate((LocalDate) row.values().get("expiryDate"));
        e.setRenewalDate((LocalDate) row.values().get("renewalDate"));
        if (row.values().get("costTotal") instanceof BigDecimal ct) e.setCostTotal(ct);
        String curr = row.getString("costCurrency");
        if (curr != null) e.setCostCurrency(curr);
        e.setContractNumber(row.getString("contractNumber"));
        e.setSupportContact(row.getString("supportContact"));
        return e;
    }

    private static <E extends Enum<E>> E parseEnum(String value, Class<E> type, E def) {
        if (value == null) return def;
        try { return Enum.valueOf(type, value); } catch (IllegalArgumentException ex) { return def; }
    }

    private static Long resolveOwner(String email, Map<String, Long> map) {
        return email == null ? null : map.get(email.toLowerCase());
    }
}
