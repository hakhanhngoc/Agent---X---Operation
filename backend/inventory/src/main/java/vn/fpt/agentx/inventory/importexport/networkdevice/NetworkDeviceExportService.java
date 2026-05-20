package vn.fpt.agentx.inventory.importexport.networkdevice;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.entity.CiNetworkDevice;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.importexport.common.ExcelWriter;
import vn.fpt.agentx.inventory.repository.CiNetworkDeviceRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class NetworkDeviceExportService {

    private static final int MAX = 50_000;

    private final CiNetworkDeviceRepository repo;
    private final UserRepository userRepo;

    @Transactional(readOnly = true)
    public byte[] export(CiSearchFilter filter, String locale) {
        Specification<CiNetworkDevice> spec = CiSpecifications.all(
                CiSpecifications.<CiNetworkDevice>notDeleted(),
                CiSpecifications.<CiNetworkDevice>status(filter.statuses()),
                CiSpecifications.<CiNetworkDevice>environment(filter.environments()),
                CiSpecifications.<CiNetworkDevice>criticality(filter.criticality()),
                CiSpecifications.<CiNetworkDevice>ownedBy(filter.ownerId()),
                CiSpecifications.<CiNetworkDevice>tagNames(filter.tags()),
                CiSpecifications.<CiNetworkDevice>fullText(filter.q())
        );
        List<CiNetworkDevice> data = repo.findAll(spec, PageRequest.of(0, MAX)).getContent();
        Map<Long, String> userEmail = resolveEmails(data);
        return ExcelWriter.write(NetworkDeviceExcelSchema.COLUMNS, data, (e, key) -> value(e, key, userEmail), locale);
    }

    public byte[] downloadTemplate(String locale) {
        return ExcelWriter.writeTemplate(NetworkDeviceExcelSchema.COLUMNS, locale, NetworkDeviceExcelSchema.EXAMPLE_ROWS);
    }

    private Map<Long, String> resolveEmails(List<CiNetworkDevice> data) {
        Map<Long, String> m = new HashMap<>();
        for (CiNetworkDevice d : data) {
            if (d.getTechnicalOwnerId() != null && !m.containsKey(d.getTechnicalOwnerId()))
                userRepo.findById(d.getTechnicalOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
            if (d.getBusinessOwnerId() != null && !m.containsKey(d.getBusinessOwnerId()))
                userRepo.findById(d.getBusinessOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
        }
        return m;
    }

    private static Object value(CiNetworkDevice d, String key, Map<Long, String> email) {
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
            case "deviceType" -> d.getDeviceType();
            case "model" -> d.getModel();
            case "serialNumber" -> d.getSerialNumber();
            case "mgmtIp" -> d.getMgmtIp();
            case "mgmtVlan" -> d.getMgmtVlan();
            case "portCount" -> d.getPortCount();
            case "firmwareVersion" -> d.getFirmwareVersion();
            case "licenseTier" -> d.getLicenseTier();
            case "location" -> d.getLocation();
            case "rack" -> d.getRack();
            case "rackUnit" -> d.getRackUnit();
            case "powerWatts" -> d.getPowerWatts();
            case "installDate" -> d.getInstallDate();
            default -> null;
        };
    }
}
