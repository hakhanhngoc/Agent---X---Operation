package vn.fpt.agentx.inventory.dto.database;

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

public record CiDatabaseRequest(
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

        @NotBlank @Size(max = 255) String dbName,
        String instanceName,
        @NotBlank @Pattern(regexp = "ORACLE|MYSQL|MARIADB|POSTGRESQL|SQLITE|SQL_SERVER|MONGODB|REDIS") String engine,
        String engineVersion,
        String edition,
        String host,
        @Positive @Max(65535) Integer port,
        String deploymentModel,
        String storageEngine,
        @Positive BigDecimal currentSizeGb,
        @Positive BigDecimal maxSizeGb,
        String authMethod,
        String connectionStringTemplate,
        Boolean encryptionAtRest,
        Boolean encryptionInTransit,
        String backupSchedule,
        @Positive Integer retentionDays,
        @Positive Integer rpoMinutes,
        @Positive Integer rtoMinutes,
        String vaultSecretPath,

        // ── Health Check fields ─────────────────────────────────────────
        @Size(max = 64) String dbMonitoringUsername,
        // Plain password sent từ FE — BE sẽ encrypt trước khi lưu. Để rỗng (null/"")
        // nghĩa là không thay đổi password đang lưu.
        String dbMonitoringPassword,
        @Size(max = 48) String dbTopology,
        @Size(max = 128) String dbClusterName,
        @Size(max = 48) String dbRoleInCluster,
        @Positive Integer dbExpectedClusterSize
) {}
