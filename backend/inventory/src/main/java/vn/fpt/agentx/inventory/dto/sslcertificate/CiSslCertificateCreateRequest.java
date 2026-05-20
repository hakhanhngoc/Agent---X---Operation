package vn.fpt.agentx.inventory.dto.sslcertificate;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

public record CiSslCertificateCreateRequest(
        @NotBlank @Size(max = 64) @Pattern(regexp = "^[A-Z0-9._-]+$") String code,
        @NotBlank @Size(max = 255) String name,
        @Size(max = 4000) String description,
        CiStatus status,
        Environment environment,
        BusinessCriticality businessCriticality,
        Long technicalOwnerId, Long businessOwnerId,
        @Size(max = 128) String vendor, @Size(max = 255) String vendorContact,
        LocalDate goLiveDate, LocalDate warrantyExpiryDate, BigDecimal costMonthly,
        Map<String, Object> extraAttributes, Set<String> tags,

        @NotBlank @Size(max = 255) String commonName,
        String san,
        Integer sanCount,
        @Size(max = 255) String issuer,
        @Size(max = 128) String serialNumber,
        @Size(max = 64) String fingerprintSha256,
        LocalDate validFrom,
        @NotNull LocalDate validTo,
        @Size(max = 32) String keyAlgorithm,
        Integer keySize,
        @Size(max = 64) String signatureAlgorithm,
        @Size(max = 512) String certChainUrl,
        Boolean autoRenew,
        @Size(max = 64) String renewalProvider
) {}
