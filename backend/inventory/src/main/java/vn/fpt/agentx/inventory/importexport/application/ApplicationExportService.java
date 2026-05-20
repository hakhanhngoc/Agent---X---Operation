package vn.fpt.agentx.inventory.importexport.application;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.entity.CiApplication;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.importexport.common.ExcelWriter;
import vn.fpt.agentx.inventory.repository.CiApplicationRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ApplicationExportService {

    private static final int MAX = 50_000;

    private final CiApplicationRepository repo;
    private final UserRepository userRepo;

    @Transactional(readOnly = true)
    public byte[] export(CiSearchFilter filter, String locale) {
        Specification<CiApplication> spec = CiSpecifications.all(
                CiSpecifications.<CiApplication>notDeleted(),
                CiSpecifications.<CiApplication>status(filter.statuses()),
                CiSpecifications.<CiApplication>environment(filter.environments()),
                CiSpecifications.<CiApplication>criticality(filter.criticality()),
                CiSpecifications.<CiApplication>ownedBy(filter.ownerId()),
                CiSpecifications.<CiApplication>tagNames(filter.tags()),
                CiSpecifications.<CiApplication>fullText(filter.q())
        );
        List<CiApplication> data = repo.findAll(spec, PageRequest.of(0, MAX)).getContent();
        Map<Long, String> email = resolveEmails(data);
        return ExcelWriter.write(ApplicationExcelSchema.COLUMNS, data, (a, key) -> value(a, key, email), locale);
    }

    public byte[] downloadTemplate(String locale) {
        return ExcelWriter.writeTemplate(ApplicationExcelSchema.COLUMNS, locale, ApplicationExcelSchema.EXAMPLE_ROWS);
    }

    private Map<Long, String> resolveEmails(List<CiApplication> data) {
        Map<Long, String> m = new HashMap<>();
        for (CiApplication a : data) {
            if (a.getTechnicalOwnerId() != null && !m.containsKey(a.getTechnicalOwnerId())) {
                userRepo.findById(a.getTechnicalOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
            }
            if (a.getBusinessOwnerId() != null && !m.containsKey(a.getBusinessOwnerId())) {
                userRepo.findById(a.getBusinessOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
            }
        }
        return m;
    }

    private static Object value(CiApplication a, String key, Map<Long, String> email) {
        return switch (key) {
            case "code" -> a.getCode();
            case "name" -> a.getName();
            case "description" -> a.getDescription();
            case "status" -> a.getStatus() == null ? null : a.getStatus().name();
            case "environment" -> a.getEnvironment() == null ? null : a.getEnvironment().name();
            case "businessCriticality" -> a.getBusinessCriticality() == null ? null : a.getBusinessCriticality().name();
            case "technicalOwnerEmail" -> email.get(a.getTechnicalOwnerId());
            case "businessOwnerEmail" -> email.get(a.getBusinessOwnerId());
            case "vendor" -> a.getVendor();
            case "vendorContact" -> a.getVendorContact();
            case "goLiveDate" -> a.getGoLiveDate();
            case "warrantyExpiryDate" -> a.getWarrantyExpiryDate();
            case "costMonthly" -> a.getCostMonthly();
            case "tags" -> a.getTags().stream().map(Tag::getName).collect(Collectors.joining(","));
            case "appName" -> a.getAppName();
            case "version" -> a.getAppVersion();
            case "appType" -> a.getAppType();
            case "url" -> a.getUrl();
            case "techStack" -> a.getTechStack();
            case "framework" -> a.getFramework();
            case "repositoryUrl" -> a.getRepositoryUrl();
            case "cicdPipelineUrl" -> a.getCicdPipelineUrl();
            case "userCount" -> a.getUserCount();
            case "slaUptimePercent" -> a.getSlaUptimePercent();
            case "licenseType" -> a.getLicenseType();
            case "licenseCount" -> a.getLicenseCount();
            case "licenseExpiryDate" -> a.getLicenseExpiryDate();
            case "licenseCost" -> a.getLicenseCost();
            case "department" -> a.getDepartment();
            default -> null;
        };
    }
}
