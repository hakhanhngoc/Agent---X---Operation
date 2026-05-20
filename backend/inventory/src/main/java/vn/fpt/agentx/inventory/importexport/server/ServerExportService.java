package vn.fpt.agentx.inventory.importexport.server;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.entity.CiServer;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.importexport.common.ExcelWriter;
import vn.fpt.agentx.inventory.repository.CiServerRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ServerExportService {

    private static final int MAX_EXPORT_ROWS = 50_000;

    private final CiServerRepository repo;
    private final UserRepository userRepo;

    @Transactional(readOnly = true)
    public byte[] export(CiSearchFilter filter, String locale) {
        Specification<CiServer> spec = CiSpecifications.all(
                CiSpecifications.<CiServer>notDeleted(),
                CiSpecifications.<CiServer>status(filter.statuses()),
                CiSpecifications.<CiServer>environment(filter.environments()),
                CiSpecifications.<CiServer>criticality(filter.criticality()),
                CiSpecifications.<CiServer>ownedBy(filter.ownerId()),
                CiSpecifications.<CiServer>tagNames(filter.tags()),
                CiSpecifications.<CiServer>fullText(filter.q())
        );
        List<CiServer> data = repo.findAll(spec, PageRequest.of(0, MAX_EXPORT_ROWS)).getContent();
        Map<Long, String> userIdToEmail = resolveEmails(data);

        return ExcelWriter.write(ServerExcelSchema.COLUMNS, data,
                (entity, key) -> extractValue(entity, key, userIdToEmail),
                locale);
    }

    public byte[] downloadTemplate(String locale) {
        return ExcelWriter.writeTemplate(ServerExcelSchema.COLUMNS, locale, ServerExcelSchema.EXAMPLE_ROWS);
    }

    private Map<Long, String> resolveEmails(List<CiServer> data) {
        Map<Long, String> map = new HashMap<>();
        data.forEach(s -> {
            if (s.getTechnicalOwnerId() != null && !map.containsKey(s.getTechnicalOwnerId())) {
                userRepo.findById(s.getTechnicalOwnerId()).ifPresent(u -> map.put(u.getId(), u.getEmail()));
            }
            if (s.getBusinessOwnerId() != null && !map.containsKey(s.getBusinessOwnerId())) {
                userRepo.findById(s.getBusinessOwnerId()).ifPresent(u -> map.put(u.getId(), u.getEmail()));
            }
        });
        return map;
    }

    private static Object extractValue(CiServer s, String key, Map<Long, String> userEmail) {
        return switch (key) {
            case "code" -> s.getCode();
            case "name" -> s.getName();
            case "description" -> s.getDescription();
            case "status" -> s.getStatus() == null ? null : s.getStatus().name();
            case "environment" -> s.getEnvironment() == null ? null : s.getEnvironment().name();
            case "businessCriticality" -> s.getBusinessCriticality() == null ? null : s.getBusinessCriticality().name();
            case "technicalOwnerEmail" -> userEmail.get(s.getTechnicalOwnerId());
            case "businessOwnerEmail" -> userEmail.get(s.getBusinessOwnerId());
            case "vendor" -> s.getVendor();
            case "vendorContact" -> s.getVendorContact();
            case "goLiveDate" -> s.getGoLiveDate();
            case "warrantyExpiryDate" -> s.getWarrantyExpiryDate();
            case "costMonthly" -> s.getCostMonthly();
            case "tags" -> s.getTags().stream().map(Tag::getName).collect(Collectors.joining(","));
            case "hostname" -> s.getHostname();
            case "fqdn" -> s.getFqdn();
            case "ipPrivate" -> s.getIpPrivate();
            case "ipPublic" -> s.getIpPublic();
            case "macAddress" -> s.getMacAddress();
            case "serverType" -> s.getServerType();
            case "manufacturer" -> s.getManufacturer();
            case "model" -> s.getModel();
            case "serialNumber" -> s.getSerialNumber();
            case "cpuCores" -> s.getCpuCores();
            case "cpuModel" -> s.getCpuModel();
            case "ramGb" -> s.getRamGb();
            case "diskTotalGb" -> s.getDiskTotalGb();
            case "diskType" -> s.getDiskType();
            case "osName" -> s.getOsName();
            case "osVersion" -> s.getOsVersion();
            case "kernelVersion" -> s.getKernelVersion();
            case "architecture" -> s.getArchitecture();
            case "hypervisor" -> s.getHypervisor();
            case "clusterName" -> s.getClusterName();
            case "datacenter" -> s.getDatacenter();
            case "rack" -> s.getRack();
            case "rackUnit" -> s.getRackUnit();
            case "patchLevel" -> s.getPatchLevel();
            case "installDate" -> s.getInstallDate();
            default -> null;
        };
    }
}
