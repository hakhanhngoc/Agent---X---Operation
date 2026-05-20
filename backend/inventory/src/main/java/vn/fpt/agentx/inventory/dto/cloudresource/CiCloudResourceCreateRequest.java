package vn.fpt.agentx.inventory.dto.cloudresource;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

public record CiCloudResourceCreateRequest(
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

        @NotBlank @Pattern(regexp = "AWS|AZURE|GCP|OCI|FPT_CLOUD|VIETTEL_CLOUD|VNG_CLOUD") String provider,
        @NotBlank @Size(max = 64) String resourceKind,
        @Size(max = 64) String region,
        @Size(max = 128) String accountId,
        @Size(max = 255) String resourceId,
        @Size(max = 64) String instanceType,
        @Size(max = 32) String state,
        @Size(max = 8) String costCurrency,
        Map<String, Object> tagsJson,
        Instant lastSyncedAt
) {}
