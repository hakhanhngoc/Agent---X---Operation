package vn.fpt.agentx.inventory.dto.sslcertificate;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiSslCertificate;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

public record CiSslCertificateResponse(
        Long id, String code, String name, String description,
        CiStatus status, Environment environment, BusinessCriticality businessCriticality,
        Long technicalOwnerId, Long businessOwnerId,
        String vendor, String vendorContact,
        LocalDate goLiveDate, LocalDate warrantyExpiryDate, BigDecimal costMonthly,
        Map<String, Object> extraAttributes, Set<String> tags,

        String commonName, String san, Integer sanCount,
        String issuer, String serialNumber, String fingerprintSha256,
        LocalDate validFrom, LocalDate validTo,
        Integer daysUntilExpiry,
        String keyAlgorithm, Integer keySize, String signatureAlgorithm,
        String certChainUrl, boolean autoRenew, String renewalProvider,

        Instant createdAt, Instant updatedAt, Long version
) {
    public static CiSslCertificateResponse from(CiSslCertificate s) {
        LocalDate today = LocalDate.now();
        Integer daysUntil = s.getValidTo() == null
                ? null
                : (int) java.time.temporal.ChronoUnit.DAYS.between(today, s.getValidTo());
        return new CiSslCertificateResponse(
                s.getId(), s.getCode(), s.getName(), s.getDescription(),
                s.getStatus(), s.getEnvironment(), s.getBusinessCriticality(),
                s.getTechnicalOwnerId(), s.getBusinessOwnerId(),
                s.getVendor(), s.getVendorContact(),
                s.getGoLiveDate(), s.getWarrantyExpiryDate(), s.getCostMonthly(),
                s.getExtraAttributes(),
                s.getTags().stream().map(Tag::getName).collect(Collectors.toSet()),
                s.getCommonName(), s.getSan(), s.getSanCount(),
                s.getIssuer(), s.getSerialNumber(), s.getFingerprintSha256(),
                s.getValidFrom(), s.getValidTo(), daysUntil,
                s.getKeyAlgorithm(), s.getKeySize(), s.getSignatureAlgorithm(),
                s.getCertChainUrl(), s.isAutoRenew(), s.getRenewalProvider(),
                s.getCreatedAt(), s.getUpdatedAt(), s.getVersion()
        );
    }
}
