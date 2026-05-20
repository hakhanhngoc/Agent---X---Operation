package vn.fpt.agentx.inventory.importexport.server;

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
import vn.fpt.agentx.inventory.entity.CiServer;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.ResourceType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;
import vn.fpt.agentx.inventory.importexport.common.ImportError;
import vn.fpt.agentx.inventory.importexport.common.ImportResult;
import vn.fpt.agentx.inventory.importexport.common.RowData;
import vn.fpt.agentx.inventory.importexport.job.ImportJob;
import vn.fpt.agentx.inventory.importexport.job.ImportJobService;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiServerRepository;
import vn.fpt.agentx.inventory.service.TagService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class ServerImportService {

    private static final int MAX_ROWS = 10_000;
    private static final long MAX_FILE_SIZE = 10L * 1024 * 1024;

    private final CiServerRepository serverRepo;
    private final CiRepository ciRepo;
    private final UserRepository userRepo;
    private final TagService tagService;
    private final ImportJobService jobService;

    /**
     * Single @Transactional entry. Validate → if errors save FAILED job in REQUIRES_NEW & return.
     * Else save all entities + SUCCESS job in this tx. On constraint violation, mark rollback
     * and persist FAILED job in separate tx.
     */
    @Audited(action = AuditAction.IMPORT, entityType = "ci_server", entityId = "#result.jobId")
    @Transactional
    public ImportResult importFile(MultipartFile file, Long userId) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("import.error.invalid_format");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new BusinessException("import.error.file_too_large", MAX_FILE_SIZE / 1024 / 1024);
        }

        var parsed = ExcelReader.parse(file, ServerExcelSchema.COLUMNS);
        List<ImportError> errors = new ArrayList<>(parsed.errors());
        List<RowData> rows = parsed.rows();

        if (rows.size() > MAX_ROWS) {
            throw new BusinessException("import.error.too_many_rows", MAX_ROWS);
        }

        Map<String, Long> emailToUserId = validateBusiness(rows, errors);

        if (!errors.isEmpty()) {
            ImportJob saved = jobService.saveFailed(
                    ResourceType.SERVER, file.getOriginalFilename(), file.getSize(),
                    rows.size(), errors, userId);
            return new ImportResult(saved.getId(), ResourceType.SERVER,
                    ImportResult.Status.FAILED, rows.size(), 0, errors.size(), errors);
        }

        try {
            for (RowData row : rows) {
                serverRepo.save(buildEntity(row, emailToUserId));
            }
            ImportJob job = jobService.saveSuccess(
                    ResourceType.SERVER, file.getOriginalFilename(), file.getSize(),
                    rows.size(), userId);
            return new ImportResult(job.getId(), ResourceType.SERVER,
                    ImportResult.Status.SUCCESS, rows.size(), rows.size(), 0, List.of());
        } catch (DataIntegrityViolationException e) {
            log.warn("Server import constraint violation — rolling back batch", e);
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            List<ImportError> dbErrors = List.of(
                    ImportError.row(0, "import.error.constraint_violation"));
            ImportJob failed = jobService.saveFailed(
                    ResourceType.SERVER, file.getOriginalFilename(), file.getSize(),
                    rows.size(), dbErrors, userId);
            return new ImportResult(failed.getId(), ResourceType.SERVER,
                    ImportResult.Status.FAILED, rows.size(), 0, 1, dbErrors);
        }
    }

    private Map<String, Long> validateBusiness(List<RowData> rows, List<ImportError> errors) {
        // 1. Duplicate code within file
        Set<String> codesInFile = new HashSet<>();
        for (RowData r : rows) {
            String code = r.getString("code");
            if (code != null && !codesInFile.add(code)) {
                errors.add(ImportError.of(r.rowNum(), "code", "ci.error.code_duplicate_in_file", code));
            }
        }

        // 2. Duplicate code in DB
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

        // 3. Owner emails resolve to users
        Set<String> emails = new HashSet<>();
        for (RowData r : rows) {
            String te = r.getString("technicalOwnerEmail");
            String be = r.getString("businessOwnerEmail");
            if (te != null) emails.add(te);
            if (be != null) emails.add(be);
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

    private CiServer buildEntity(RowData row, Map<String, Long> emailMap) {
        CiServer s = new CiServer();
        s.setCode(row.getString("code"));
        s.setName(row.getString("name"));
        s.setDescription(row.getString("description"));
        s.setStatus(parseEnum(row.getString("status"), CiStatus.class, CiStatus.PLANNED));
        s.setEnvironment(parseEnum(row.getString("environment"), Environment.class, null));
        s.setBusinessCriticality(parseEnum(row.getString("businessCriticality"), BusinessCriticality.class, null));
        s.setTechnicalOwnerId(resolveOwner(row.getString("technicalOwnerEmail"), emailMap));
        s.setBusinessOwnerId(resolveOwner(row.getString("businessOwnerEmail"), emailMap));
        s.setVendor(row.getString("vendor"));
        s.setVendorContact(row.getString("vendorContact"));
        s.setGoLiveDate((LocalDate) row.values().get("goLiveDate"));
        s.setWarrantyExpiryDate((LocalDate) row.values().get("warrantyExpiryDate"));
        if (row.values().get("costMonthly") instanceof BigDecimal cm) s.setCostMonthly(cm);
        s.setExtraAttributes(new HashMap<>());

        @SuppressWarnings("unchecked")
        Set<String> tagNames = (Set<String>) row.values().get("tags");
        if (tagNames != null && !tagNames.isEmpty()) {
            s.setTags(tagService.resolveOrCreate(tagNames));
        }

        s.setHostname(row.getString("hostname"));
        s.setFqdn(row.getString("fqdn"));
        s.setIpPrivate(row.getString("ipPrivate"));
        s.setIpPublic(row.getString("ipPublic"));
        s.setMacAddress(row.getString("macAddress"));
        s.setServerType(row.getString("serverType"));
        s.setManufacturer(row.getString("manufacturer"));
        s.setModel(row.getString("model"));
        s.setSerialNumber(row.getString("serialNumber"));
        s.setCpuCores((Integer) row.values().get("cpuCores"));
        s.setCpuModel(row.getString("cpuModel"));
        s.setRamGb((Integer) row.values().get("ramGb"));
        s.setDiskTotalGb((Integer) row.values().get("diskTotalGb"));
        s.setDiskType(row.getString("diskType"));
        s.setOsName(row.getString("osName"));
        s.setOsVersion(row.getString("osVersion"));
        s.setKernelVersion(row.getString("kernelVersion"));
        s.setArchitecture(row.getString("architecture"));
        s.setHypervisor(row.getString("hypervisor"));
        s.setClusterName(row.getString("clusterName"));
        s.setDatacenter(row.getString("datacenter"));
        s.setRack(row.getString("rack"));
        s.setRackUnit((Integer) row.values().get("rackUnit"));
        s.setPatchLevel(row.getString("patchLevel"));
        s.setInstallDate((LocalDate) row.values().get("installDate"));
        return s;
    }

    private static <E extends Enum<E>> E parseEnum(String value, Class<E> type, E defaultValue) {
        if (value == null) return defaultValue;
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException e) {
            return defaultValue;
        }
    }

    private static Long resolveOwner(String email, Map<String, Long> emailMap) {
        if (email == null) return null;
        return Optional.ofNullable(emailMap.get(email.toLowerCase())).orElse(null);
    }
}
