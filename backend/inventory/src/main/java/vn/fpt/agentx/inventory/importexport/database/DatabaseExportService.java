package vn.fpt.agentx.inventory.importexport.database;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.entity.CiDatabase;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.importexport.common.ExcelWriter;
import vn.fpt.agentx.inventory.repository.CiDatabaseRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DatabaseExportService {

    private static final int MAX = 50_000;

    private final CiDatabaseRepository repo;
    private final UserRepository userRepo;

    @Transactional(readOnly = true)
    public byte[] export(CiSearchFilter filter, String locale) {
        Specification<CiDatabase> spec = CiSpecifications.all(
                CiSpecifications.<CiDatabase>notDeleted(),
                CiSpecifications.<CiDatabase>status(filter.statuses()),
                CiSpecifications.<CiDatabase>environment(filter.environments()),
                CiSpecifications.<CiDatabase>criticality(filter.criticality()),
                CiSpecifications.<CiDatabase>ownedBy(filter.ownerId()),
                CiSpecifications.<CiDatabase>tagNames(filter.tags()),
                CiSpecifications.<CiDatabase>fullText(filter.q())
        );
        List<CiDatabase> data = repo.findAll(spec, PageRequest.of(0, MAX)).getContent();
        Map<Long, String> userEmail = resolveEmails(data);
        return ExcelWriter.write(DatabaseExcelSchema.COLUMNS, data, (d, key) -> value(d, key, userEmail), locale);
    }

    public byte[] downloadTemplate(String locale) {
        return ExcelWriter.writeTemplate(DatabaseExcelSchema.COLUMNS, locale, DatabaseExcelSchema.EXAMPLE_ROWS);
    }

    private Map<Long, String> resolveEmails(List<CiDatabase> data) {
        Map<Long, String> m = new HashMap<>();
        for (CiDatabase d : data) {
            if (d.getTechnicalOwnerId() != null && !m.containsKey(d.getTechnicalOwnerId())) {
                userRepo.findById(d.getTechnicalOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
            }
            if (d.getBusinessOwnerId() != null && !m.containsKey(d.getBusinessOwnerId())) {
                userRepo.findById(d.getBusinessOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
            }
        }
        return m;
    }

    private static Object value(CiDatabase d, String key, Map<Long, String> email) {
        return switch (key) {
            case "code" -> d.getCode();
            case "name" -> d.getName();
            case "description" -> d.getDescription();
            case "status" -> d.getStatus() == null ? null : d.getStatus().name();
            case "environment" -> d.getEnvironment() == null ? null : d.getEnvironment().name();
            case "businessCriticality" -> d.getBusinessCriticality() == null ? null : d.getBusinessCriticality().name();
            case "technicalOwnerEmail" -> email.get(d.getTechnicalOwnerId());
            case "businessOwnerEmail" -> email.get(d.getBusinessOwnerId());
            case "vendor" -> d.getVendor();
            case "vendorContact" -> d.getVendorContact();
            case "goLiveDate" -> d.getGoLiveDate();
            case "warrantyExpiryDate" -> d.getWarrantyExpiryDate();
            case "costMonthly" -> d.getCostMonthly();
            case "tags" -> d.getTags().stream().map(Tag::getName).collect(Collectors.joining(","));
            case "dbName" -> d.getDbName();
            case "instanceName" -> d.getInstanceName();
            case "engine" -> d.getEngine();
            case "engineVersion" -> d.getEngineVersion();
            case "edition" -> d.getEdition();
            case "host" -> d.getHost();
            case "port" -> d.getPort();
            case "deploymentModel" -> d.getDeploymentModel();
            case "storageEngine" -> d.getStorageEngine();
            case "currentSizeGb" -> d.getCurrentSizeGb();
            case "maxSizeGb" -> d.getMaxSizeGb();
            case "authMethod" -> d.getAuthMethod();
            case "connectionStringTemplate" -> d.getConnectionStringTemplate();
            case "encryptionAtRest" -> d.isEncryptionAtRest();
            case "encryptionInTransit" -> d.isEncryptionInTransit();
            case "backupSchedule" -> d.getBackupSchedule();
            case "retentionDays" -> d.getRetentionDays();
            case "rpoMinutes" -> d.getRpoMinutes();
            case "rtoMinutes" -> d.getRtoMinutes();
            default -> null;
        };
    }
}
