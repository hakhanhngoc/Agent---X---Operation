package vn.fpt.agentx.inventory.dto.application;

import jakarta.validation.constraints.Max;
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
        String department,

        // ── Deployment identity (V15 + V16) ── phục vụ Inventory Discovery match
        // container_name chỉ set với Docker container (kind=CONTAINER khi discovery scan)
        @Size(max = 255) String host,
        @Positive @Max(65535) Integer port,
        @Size(max = 1024) String installPath,
        @Size(max = 255) String containerName,

        // ── Health check config (V17) ── Application Agent probe
        @Pattern(regexp = "GENERIC_HTTP|SPRING_BOOT_ACTUATOR|NODE_HEALTH_JSON|NGINX_STATUS|WEB_PAGE_ASSERT|REST_API_MULTI|TOMCAT_MANAGER|PROMETHEUS_METRICS")
        String healthCheckProfile,
        Map<String, Object> healthCheckConfig
) {}
