package vn.fpt.agentx.inventory.dto.database;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiDatabase;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

public record CiDatabaseResponse(
        Long id, String code, String name, String description,
        CiStatus status, Environment environment, BusinessCriticality businessCriticality,
        Long technicalOwnerId, Long businessOwnerId,
        String vendor, String vendorContact,
        LocalDate goLiveDate, LocalDate warrantyExpiryDate, BigDecimal costMonthly,
        Map<String, Object> extraAttributes, Set<String> tags,

        String dbName, String instanceName, String engine, String engineVersion, String edition,
        String host, Integer port, String deploymentModel, String storageEngine,
        BigDecimal currentSizeGb, BigDecimal maxSizeGb, String authMethod,
        String connectionStringTemplate, boolean encryptionAtRest, boolean encryptionInTransit,
        String backupSchedule, Integer retentionDays, Integer rpoMinutes, Integer rtoMinutes,
        String vaultSecretPath,

        // Health Check fields — password KHÔNG được trả ra, chỉ flag boolean
        String dbMonitoringUsername,
        boolean hasDbMonitoringPassword,
        String dbTopology,
        String dbClusterName,
        String dbRoleInCluster,
        Integer dbExpectedClusterSize,
        boolean healthCheckConfigured,

        Instant createdAt, Instant updatedAt, Long version
) {
    public static CiDatabaseResponse from(CiDatabase d) {
        boolean hasPwd = d.getDbMonitoringPasswordEncrypted() != null
                && !d.getDbMonitoringPasswordEncrypted().isEmpty();
        boolean hcConfigured = d.getDbMonitoringUsername() != null && hasPwd
                && d.getHost() != null;
        return new CiDatabaseResponse(
                d.getId(), d.getCode(), d.getName(), d.getDescription(),
                d.getStatus(), d.getEnvironment(), d.getBusinessCriticality(),
                d.getTechnicalOwnerId(), d.getBusinessOwnerId(),
                d.getVendor(), d.getVendorContact(),
                d.getGoLiveDate(), d.getWarrantyExpiryDate(), d.getCostMonthly(),
                d.getExtraAttributes(),
                d.getTags().stream().map(Tag::getName).collect(Collectors.toSet()),
                d.getDbName(), d.getInstanceName(), d.getEngine(), d.getEngineVersion(), d.getEdition(),
                d.getHost(), d.getPort(), d.getDeploymentModel(), d.getStorageEngine(),
                d.getCurrentSizeGb(), d.getMaxSizeGb(), d.getAuthMethod(),
                d.getConnectionStringTemplate(), d.isEncryptionAtRest(), d.isEncryptionInTransit(),
                d.getBackupSchedule(), d.getRetentionDays(), d.getRpoMinutes(), d.getRtoMinutes(),
                d.getVaultSecretPath(),
                d.getDbMonitoringUsername(),
                hasPwd,
                d.getDbTopology(),
                d.getDbClusterName(),
                d.getDbRoleInCluster(),
                d.getDbExpectedClusterSize(),
                hcConfigured,
                d.getCreatedAt(), d.getUpdatedAt(), d.getVersion()
        );
    }
}
