package vn.fpt.agentx.inventory.importexport.softwarelicense;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.entity.CiSoftwareLicense;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.importexport.common.ExcelWriter;
import vn.fpt.agentx.inventory.repository.CiSoftwareLicenseRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SoftwareLicenseExportService {

    private static final int MAX = 50_000;

    private final CiSoftwareLicenseRepository repo;
    private final UserRepository userRepo;

    @Transactional(readOnly = true)
    public byte[] export(CiSearchFilter filter, String locale) {
        Specification<CiSoftwareLicense> spec = CiSpecifications.all(
                CiSpecifications.<CiSoftwareLicense>notDeleted(),
                CiSpecifications.<CiSoftwareLicense>status(filter.statuses()),
                CiSpecifications.<CiSoftwareLicense>environment(filter.environments()),
                CiSpecifications.<CiSoftwareLicense>criticality(filter.criticality()),
                CiSpecifications.<CiSoftwareLicense>ownedBy(filter.ownerId()),
                CiSpecifications.<CiSoftwareLicense>tagNames(filter.tags()),
                CiSpecifications.<CiSoftwareLicense>fullText(filter.q())
        );
        List<CiSoftwareLicense> data = repo.findAll(spec, PageRequest.of(0, MAX)).getContent();
        Map<Long, String> userEmail = resolveEmails(data);
        return ExcelWriter.write(SoftwareLicenseExcelSchema.COLUMNS, data, (l, key) -> value(l, key, userEmail), locale);
    }

    public byte[] downloadTemplate(String locale) {
        return ExcelWriter.writeTemplate(SoftwareLicenseExcelSchema.COLUMNS, locale, SoftwareLicenseExcelSchema.EXAMPLE_ROWS);
    }

    private Map<Long, String> resolveEmails(List<CiSoftwareLicense> data) {
        Map<Long, String> m = new HashMap<>();
        for (CiSoftwareLicense d : data) {
            if (d.getTechnicalOwnerId() != null && !m.containsKey(d.getTechnicalOwnerId()))
                userRepo.findById(d.getTechnicalOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
            if (d.getBusinessOwnerId() != null && !m.containsKey(d.getBusinessOwnerId()))
                userRepo.findById(d.getBusinessOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
        }
        return m;
    }

    private static Object value(CiSoftwareLicense l, String key, Map<Long, String> email) {
        return switch (key) {
            case "code" -> l.getCode();
            case "name" -> l.getName();
            case "description" -> l.getDescription();
            case "status" -> l.getStatus() == null ? null : l.getStatus().name();
            case "environment" -> l.getEnvironment() == null ? null : l.getEnvironment().name();
            case "businessCriticality" -> l.getBusinessCriticality() == null ? null : l.getBusinessCriticality().name();
            case "technicalOwnerEmail" -> email.get(l.getTechnicalOwnerId());
            case "businessOwnerEmail" -> email.get(l.getBusinessOwnerId());
            case "vendor" -> l.getVendor();
            case "vendorContact" -> l.getVendorContact();
            case "goLiveDate" -> l.getGoLiveDate();
            case "warrantyExpiryDate" -> l.getWarrantyExpiryDate();
            case "costMonthly" -> l.getCostMonthly();
            case "tags" -> l.getTags().stream().map(Tag::getName).collect(Collectors.joining(","));
            case "product" -> l.getProduct();
            case "licenseType" -> l.getLicenseType();
            case "licenseKey" -> l.getLicenseKey();
            case "publisher" -> l.getPublisher();
            case "seatsTotal" -> l.getSeatsTotal();
            case "seatsUsed" -> l.getSeatsUsed();
            case "purchaseDate" -> l.getPurchaseDate();
            case "activationDate" -> l.getActivationDate();
            case "expiryDate" -> l.getExpiryDate();
            case "renewalDate" -> l.getRenewalDate();
            case "costTotal" -> l.getCostTotal();
            case "costCurrency" -> l.getCostCurrency();
            case "contractNumber" -> l.getContractNumber();
            case "supportContact" -> l.getSupportContact();
            default -> null;
        };
    }
}
