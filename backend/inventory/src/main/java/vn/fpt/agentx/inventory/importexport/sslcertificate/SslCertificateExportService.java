package vn.fpt.agentx.inventory.importexport.sslcertificate;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.entity.CiSslCertificate;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.importexport.common.ExcelWriter;
import vn.fpt.agentx.inventory.repository.CiSpecifications;
import vn.fpt.agentx.inventory.repository.CiSslCertificateRepository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SslCertificateExportService {

    private static final int MAX = 50_000;

    private final CiSslCertificateRepository repo;
    private final UserRepository userRepo;

    @Transactional(readOnly = true)
    public byte[] export(CiSearchFilter filter, String locale) {
        Specification<CiSslCertificate> spec = CiSpecifications.all(
                CiSpecifications.<CiSslCertificate>notDeleted(),
                CiSpecifications.<CiSslCertificate>status(filter.statuses()),
                CiSpecifications.<CiSslCertificate>environment(filter.environments()),
                CiSpecifications.<CiSslCertificate>criticality(filter.criticality()),
                CiSpecifications.<CiSslCertificate>ownedBy(filter.ownerId()),
                CiSpecifications.<CiSslCertificate>tagNames(filter.tags()),
                CiSpecifications.<CiSslCertificate>fullText(filter.q())
        );
        List<CiSslCertificate> data = repo.findAll(spec, PageRequest.of(0, MAX)).getContent();
        Map<Long, String> userEmail = resolveEmails(data);
        return ExcelWriter.write(SslCertificateExcelSchema.COLUMNS, data, (s, key) -> value(s, key, userEmail), locale);
    }

    public byte[] downloadTemplate(String locale) {
        return ExcelWriter.writeTemplate(SslCertificateExcelSchema.COLUMNS, locale, SslCertificateExcelSchema.EXAMPLE_ROWS);
    }

    private Map<Long, String> resolveEmails(List<CiSslCertificate> data) {
        Map<Long, String> m = new HashMap<>();
        for (CiSslCertificate d : data) {
            if (d.getTechnicalOwnerId() != null && !m.containsKey(d.getTechnicalOwnerId()))
                userRepo.findById(d.getTechnicalOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
            if (d.getBusinessOwnerId() != null && !m.containsKey(d.getBusinessOwnerId()))
                userRepo.findById(d.getBusinessOwnerId()).ifPresent(u -> m.put(u.getId(), u.getEmail()));
        }
        return m;
    }

    private static Object value(CiSslCertificate s, String key, Map<Long, String> email) {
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
            case "commonName" -> s.getCommonName();
            case "san" -> s.getSan();
            case "sanCount" -> s.getSanCount();
            case "issuer" -> s.getIssuer();
            case "serialNumber" -> s.getSerialNumber();
            case "fingerprintSha256" -> s.getFingerprintSha256();
            case "validFrom" -> s.getValidFrom();
            case "validTo" -> s.getValidTo();
            case "keyAlgorithm" -> s.getKeyAlgorithm();
            case "keySize" -> s.getKeySize();
            case "signatureAlgorithm" -> s.getSignatureAlgorithm();
            case "certChainUrl" -> s.getCertChainUrl();
            case "autoRenew" -> s.isAutoRenew();
            case "renewalProvider" -> s.getRenewalProvider();
            default -> null;
        };
    }
}
