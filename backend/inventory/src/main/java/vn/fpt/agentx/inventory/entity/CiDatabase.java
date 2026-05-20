package vn.fpt.agentx.inventory.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Table(name = "ci_database")
@DiscriminatorValue(ResourceType.DATABASE)
@PrimaryKeyJoinColumn(name = "ci_id")
@Getter
@Setter
@NoArgsConstructor
public class CiDatabase extends Ci {

    @Column(name = "db_name", nullable = false, length = 255)
    private String dbName;

    @Column(name = "instance_name", length = 128)
    private String instanceName;

    @Column(nullable = false, length = 32)
    private String engine;       // ORACLE, MYSQL, MARIADB, POSTGRESQL, SQLITE, SQL_SERVER

    @Column(name = "engine_version", length = 64)
    private String engineVersion;

    @Column(length = 32)
    private String edition;

    @Column(length = 255)
    private String host;

    private Integer port;

    @Column(name = "deployment_model", length = 32)
    private String deploymentModel;

    @Column(name = "storage_engine", length = 64)
    private String storageEngine;

    @Column(name = "current_size_gb", precision = 15, scale = 2)
    private BigDecimal currentSizeGb;

    @Column(name = "max_size_gb", precision = 15, scale = 2)
    private BigDecimal maxSizeGb;

    @Column(name = "auth_method", length = 32)
    private String authMethod;

    @Column(name = "connection_string_template", columnDefinition = "TEXT")
    private String connectionStringTemplate;

    @Column(name = "is_encryption_at_rest", nullable = false)
    private boolean encryptionAtRest;

    @Column(name = "is_encryption_in_transit", nullable = false)
    private boolean encryptionInTransit;

    @Column(name = "backup_schedule", length = 128)
    private String backupSchedule;

    @Column(name = "retention_days")
    private Integer retentionDays;

    @Column(name = "rpo_minutes")
    private Integer rpoMinutes;

    @Column(name = "rto_minutes")
    private Integer rtoMinutes;

    @Column(name = "vault_secret_path", length = 255)
    private String vaultSecretPath;

    // ── Health Check fields (V13) ────────────────────────────────────────
    // Tách riêng với connection_string_template (application connection) — cái này
    // là DB read-only user cho health check agent.
    @Column(name = "db_monitoring_username", length = 64)
    private String dbMonitoringUsername;

    @Column(name = "db_monitoring_password_encrypted", columnDefinition = "TEXT")
    private String dbMonitoringPasswordEncrypted;

    @Column(name = "db_topology", length = 48)
    private String dbTopology;

    @Column(name = "db_cluster_name", length = 128)
    private String dbClusterName;

    @Column(name = "db_role_in_cluster", length = 48)
    private String dbRoleInCluster;

    @Column(name = "db_expected_cluster_size")
    private Integer dbExpectedClusterSize;
}
