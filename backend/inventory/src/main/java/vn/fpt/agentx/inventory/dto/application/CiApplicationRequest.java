package vn.fpt.agentx.inventory.dto.application;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

public record CiApplicationRequest(
        @NotBlank @Size(max = 64) @Pattern(regexp = "^[A-Z0-9._-]+$") String code,
        @NotBlank @Size(max = 255) String name,
        String description,
        CiStatus status,
        Environment environment,
        BusinessCriticality businessCriticality,
        Long technicalOwnerId,
        Long businessOwnerId,
        String vendor,
        String vendorContact,
        LocalDate goLiveDate,
        LocalDate warrantyExpiryDate,
        BigDecimal costMonthly,
        Map<String, Object> extraAttributes,
        Set<String> tags,

        @NotBlank @Size(max = 255) String appName,
        String version,
        @Pattern(regexp = "WEB|MOBILE|DESKTOP|MICROSERVICE|BATCH_JOB") String appType,
        @Size(max = 512) String url,
        String techStack,
        String framework,
        @Size(max = 512) String repositoryUrl,
        @Size(max = 512) String cicdPipelineUrl,
        @Positive Integer userCount,
        BigDecimal slaUptimePercent,
        @Pattern(regexp = "PER_USER|PER_CORE|SUBSCRIPTION|PERPETUAL") String licenseType,
        @Positive Integer licenseCount,
        LocalDate licenseExpiryDate,
        BigDecimal licenseCost,
        String department
) {}
