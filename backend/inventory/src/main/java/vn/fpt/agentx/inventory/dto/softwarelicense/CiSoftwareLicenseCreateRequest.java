package vn.fpt.agentx.inventory.dto.softwarelicense;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

public record CiSoftwareLicenseCreateRequest(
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

        @NotBlank @Size(max = 255) String product,
        @NotBlank @Pattern(regexp = "PERPETUAL|SUBSCRIPTION|CONCURRENT|NAMED_USER|SITE|OEM|TRIAL")
        String licenseType,
        @Size(max = 512) String licenseKey,
        @Size(max = 128) String publisher,
        @PositiveOrZero Integer seatsTotal,
        @PositiveOrZero Integer seatsUsed,
        LocalDate purchaseDate,
        LocalDate activationDate,
        LocalDate expiryDate,
        LocalDate renewalDate,
        BigDecimal costTotal,
        @Size(max = 8) String costCurrency,
        @Size(max = 128) String contractNumber,
        @Size(max = 255) String supportContact
) {}
