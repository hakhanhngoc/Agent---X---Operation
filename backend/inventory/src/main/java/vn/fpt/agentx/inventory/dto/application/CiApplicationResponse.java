package vn.fpt.agentx.inventory.dto.application;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiApplication;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

public record CiApplicationResponse(
        Long id, String code, String name, String description,
        CiStatus status, Environment environment, BusinessCriticality businessCriticality,
        Long technicalOwnerId, Long businessOwnerId,
        String vendor, String vendorContact,
        LocalDate goLiveDate, LocalDate warrantyExpiryDate, BigDecimal costMonthly,
        Map<String, Object> extraAttributes, Set<String> tags,

        String appName, String version, String appType, String url,
        String techStack, String framework, String repositoryUrl, String cicdPipelineUrl,
        Integer userCount, BigDecimal slaUptimePercent,
        String licenseType, Integer licenseCount, LocalDate licenseExpiryDate, BigDecimal licenseCost,
        String department,

        // ── Deployment identity (V15 + V16) ── 4-key Inventory Discovery match
        String host, Integer port, String installPath, String containerName,

        // ── Health check (V17) ──
        String healthCheckProfile, Map<String, Object> healthCheckConfig,

        Instant createdAt, Instant updatedAt, Long version_
) {
    public static CiApplicationResponse from(CiApplication a) {
        return new CiApplicationResponse(
                a.getId(), a.getCode(), a.getName(), a.getDescription(),
                a.getStatus(), a.getEnvironment(), a.getBusinessCriticality(),
                a.getTechnicalOwnerId(), a.getBusinessOwnerId(),
                a.getVendor(), a.getVendorContact(),
                a.getGoLiveDate(), a.getWarrantyExpiryDate(), a.getCostMonthly(),
                a.getExtraAttributes(),
                a.getTags().stream().map(Tag::getName).collect(Collectors.toSet()),
                a.getAppName(), a.getAppVersion(), a.getAppType(), a.getUrl(),
                a.getTechStack(), a.getFramework(), a.getRepositoryUrl(), a.getCicdPipelineUrl(),
                a.getUserCount(), a.getSlaUptimePercent(),
                a.getLicenseType(), a.getLicenseCount(), a.getLicenseExpiryDate(), a.getLicenseCost(),
                a.getDepartment(),
                a.getHost(), a.getPort(), a.getInstallPath(), a.getContainerName(),
                a.getHealthCheckProfile(), a.getHealthCheckConfig(),
                a.getCreatedAt(), a.getUpdatedAt(), a.getVersion()
        );
    }
}
