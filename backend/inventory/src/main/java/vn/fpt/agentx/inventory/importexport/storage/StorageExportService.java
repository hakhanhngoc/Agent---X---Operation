package vn.fpt.agentx.inventory.importexport.storage;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.entity.CiStorage;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.importexport.common.ExcelWriter;
import vn.fpt.agentx.inventory.repository.CiSpecifications;
import vn.fpt.agentx.inventory.repository.CiStorageRepository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class StorageExportService {

    private static final int MAX = 50_000;

    private final CiStorageRepository repo;
    private final UserRepository userRepo;

    @Transactional(readOnly = true)
    public byte[] export(CiSearchFilter filter, String locale) {
        Specification<CiStorage> spec = CiSpecifications.all(
                CiSpecifications.<CiStorage>notDeleted(),
                CiSpecifications.<CiStorage>status(filter.statuses()),
                CiSpecifications.<CiStorage>environment(filter.environments()),
                CiSpecifications.<CiStorage>criticality(filter.criticality()),
                CiSpecifications.<CiStorage>ownedBy(filter.ownerId()),
                CiSpecifications.<CiStorage>tagNames(filter.tags()),
                CiSpecifications.<CiStorage>fullText(filter.q())
        );
        List<CiStorage> data = repo.findAll(spec, PageRequest.of(0, MAX)).getContent();
        Map<Long, String> userEmail = resolveEmails(data);
        return ExcelWriter.write(StorageExcelSchema.COLUMNS, data, (s, key) -> value(s, key, userEmail), locale);
    }

    public byte[] downloadTemplate(String locale) {
        return ExcelWriter.writeTemplate(StorageExcelSchema.COLUMNS, locale, StorageExcelSchema.EXAMPLE_ROWS);
    }

    private Map<Long, String> resolveEmails(List<CiStorage> data) {
        Map<Long, String> m = new HashMap<>();
        for (CiStorage d : data) {
            if (d.getTechnicalOwnerId() != null && !m.containsKey(d.getTechnicalOwnerId()))
                userRepo.findById(d.getTechnicalOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
            if (d.getBusinessOwnerId() != null && !m.containsKey(d.getBusinessOwnerId()))
                userRepo.findById(d.getBusinessOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
        }
        return m;
    }

    private static Object value(CiStorage s, String key, Map<Long, String> email) {
        return switch (key) {
            case "code" -> s.getCode();
            case "name" -> s.getName();
            case "description" -> s.getDescription();
            case "status" -> s.getStatus() == null ? null : s.getStatus().name();
            case "environment" -> s.getEnvironment() == null ? null : s.getEnvironment().name();
            case "businessCriticality" -> s.getBusinessCriticality() == null ? null : s.getBusinessCriticality().name();
            case "technicalOwnerEmail" -> email.get(s.getTechnicalOwnerId());
            case "businessOwnerEmail" -> email.get(s.getBusinessOwnerId());
            case "vendor" -> s.getVendor();
            case "vendorContact" -> s.getVendorContact();
            case "goLiveDate" -> s.getGoLiveDate();
            case "warrantyExpiryDate" -> s.getWarrantyExpiryDate();
            case "costMonthly" -> s.getCostMonthly();
            case "tags" -> s.getTags().stream().map(Tag::getName).collect(Collectors.joining(","));
            case "storageType" -> s.getStorageType();
            case "model" -> s.getModel();
            case "serialNumber" -> s.getSerialNumber();
            case "capacityTb" -> s.getCapacityTb();
            case "usedTb" -> s.getUsedTb();
            case "protocol" -> s.getProtocol();
            case "raidLevel" -> s.getRaidLevel();
            case "iopsMax" -> s.getIopsMax();
            case "throughputMbps" -> s.getThroughputMbps();
            case "mgmtUrl" -> s.getMgmtUrl();
            case "location" -> s.getLocation();
            case "installDate" -> s.getInstallDate();
            default -> null;
        };
    }
}
