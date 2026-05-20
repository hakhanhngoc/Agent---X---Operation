package vn.fpt.agentx.inventory.importexport.cloudresource;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.entity.CiCloudResource;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.importexport.common.ExcelWriter;
import vn.fpt.agentx.inventory.repository.CiCloudResourceRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CloudResourceExportService {

    private static final int MAX = 50_000;

    private final CiCloudResourceRepository repo;
    private final UserRepository userRepo;

    @Transactional(readOnly = true)
    public byte[] export(CiSearchFilter filter, String locale) {
        Specification<CiCloudResource> spec = CiSpecifications.all(
                CiSpecifications.<CiCloudResource>notDeleted(),
                CiSpecifications.<CiCloudResource>status(filter.statuses()),
                CiSpecifications.<CiCloudResource>environment(filter.environments()),
                CiSpecifications.<CiCloudResource>criticality(filter.criticality()),
                CiSpecifications.<CiCloudResource>ownedBy(filter.ownerId()),
                CiSpecifications.<CiCloudResource>tagNames(filter.tags()),
                CiSpecifications.<CiCloudResource>fullText(filter.q())
        );
        List<CiCloudResource> data = repo.findAll(spec, PageRequest.of(0, MAX)).getContent();
        Map<Long, String> userEmail = resolveEmails(data);
        return ExcelWriter.write(CloudResourceExcelSchema.COLUMNS, data, (c, key) -> value(c, key, userEmail), locale);
    }

    public byte[] downloadTemplate(String locale) {
        return ExcelWriter.writeTemplate(CloudResourceExcelSchema.COLUMNS, locale, CloudResourceExcelSchema.EXAMPLE_ROWS);
    }

    private Map<Long, String> resolveEmails(List<CiCloudResource> data) {
        Map<Long, String> m = new HashMap<>();
        for (CiCloudResource d : data) {
            if (d.getTechnicalOwnerId() != null && !m.containsKey(d.getTechnicalOwnerId()))
                userRepo.findById(d.getTechnicalOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
            if (d.getBusinessOwnerId() != null && !m.containsKey(d.getBusinessOwnerId()))
                userRepo.findById(d.getBusinessOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
        }
        return m;
    }

    private static Object value(CiCloudResource c, String key, Map<Long, String> email) {
        return switch (key) {
            case "code" -> c.getCode();
            case "name" -> c.getName();
            case "description" -> c.getDescription();
            case "status" -> c.getStatus() == null ? null : c.getStatus().name();
            case "environment" -> c.getEnvironment() == null ? null : c.getEnvironment().name();
            case "businessCriticality" -> c.getBusinessCriticality() == null ? null : c.getBusinessCriticality().name();
            case "technicalOwnerEmail" -> email.get(c.getTechnicalOwnerId());
            case "businessOwnerEmail" -> email.get(c.getBusinessOwnerId());
            case "vendor" -> c.getVendor();
            case "vendorContact" -> c.getVendorContact();
            case "goLiveDate" -> c.getGoLiveDate();
            case "warrantyExpiryDate" -> c.getWarrantyExpiryDate();
            case "costMonthly" -> c.getCostMonthly();
            case "tags" -> c.getTags().stream().map(Tag::getName).collect(Collectors.joining(","));
            case "provider" -> c.getProvider();
            case "resourceKind" -> c.getResourceKind();
            case "region" -> c.getRegion();
            case "accountId" -> c.getAccountId();
            case "resourceId" -> c.getResourceId();
            case "instanceType" -> c.getInstanceType();
            case "state" -> c.getState();
            case "costCurrency" -> c.getCostCurrency();
            default -> null;
        };
    }
}
