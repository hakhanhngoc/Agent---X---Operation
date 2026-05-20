package vn.fpt.agentx.inventory.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.service.MfaService;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.dto.database.CiDatabaseRequest;
import vn.fpt.agentx.inventory.dto.database.CiDatabaseResponse;
import vn.fpt.agentx.inventory.entity.CiDatabase;
import vn.fpt.agentx.inventory.repository.CiDatabaseRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CiDatabaseService {

    private final CiDatabaseRepository repo;
    private final CiRepository ciRepo;
    private final TagService tagService;
    // Reuse AES-GCM của MfaService cho DB monitoring password — cùng pattern V12.
    private final MfaService mfaService;

    @Transactional(readOnly = true)
    public Page<CiDatabaseResponse> search(CiSearchFilter filter, Pageable pageable) {
        Specification<CiDatabase> spec = CiSpecifications.all(
                CiSpecifications.<CiDatabase>notDeleted(),
                CiSpecifications.<CiDatabase>status(filter.statuses()),
                CiSpecifications.<CiDatabase>environment(filter.environments()),
                CiSpecifications.<CiDatabase>criticality(filter.criticality()),
                CiSpecifications.<CiDatabase>ownedBy(filter.ownerId()),
                CiSpecifications.<CiDatabase>tagNames(filter.tags()),
                CiSpecifications.<CiDatabase>fullText(filter.q())
        );
        return repo.findAll(spec, pageable).map(CiDatabaseResponse::from);
    }

    @Transactional(readOnly = true)
    public CiDatabaseResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(CiDatabaseResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("database", id));
    }

    @Transactional
    public CiDatabaseResponse create(CiDatabaseRequest req) {
        if (ciRepo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("ci.error.code_duplicate");
        }
        CiDatabase d = new CiDatabase();
        d.setCode(req.code());
        applyAll(d, req, true);
        if (req.tags() != null) d.setTags(tagService.resolveOrCreate(req.tags()));
        return CiDatabaseResponse.from(repo.save(d));
    }

    @Transactional
    public CiDatabaseResponse update(Long id, CiDatabaseRequest req) {
        CiDatabase d = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("database", id));
        applyAll(d, req, false);
        if (req.tags() != null) d.setTags(tagService.resolveOrCreate(req.tags()));
        return CiDatabaseResponse.from(repo.save(d));
    }

    @Transactional
    public void softDelete(Long id) {
        CiDatabase d = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("database", id));
        d.setDeletedAt(Instant.now());
        repo.save(d);
    }

    private void applyAll(CiDatabase d, CiDatabaseRequest r, boolean isCreate) {
        if (r.name() != null) d.setName(r.name());
        if (r.description() != null) d.setDescription(r.description());
        if (r.status() != null) d.setStatus(r.status());
        if (r.environment() != null) d.setEnvironment(r.environment());
        if (r.businessCriticality() != null) d.setBusinessCriticality(r.businessCriticality());
        if (r.technicalOwnerId() != null) d.setTechnicalOwnerId(r.technicalOwnerId());
        if (r.businessOwnerId() != null) d.setBusinessOwnerId(r.businessOwnerId());
        if (r.vendor() != null) d.setVendor(r.vendor());
        if (r.vendorContact() != null) d.setVendorContact(r.vendorContact());
        if (r.goLiveDate() != null) d.setGoLiveDate(r.goLiveDate());
        if (r.warrantyExpiryDate() != null) d.setWarrantyExpiryDate(r.warrantyExpiryDate());
        if (r.costMonthly() != null) d.setCostMonthly(r.costMonthly());
        if (r.extraAttributes() != null) d.setExtraAttributes(new HashMap<>(r.extraAttributes()));

        if (isCreate || r.dbName() != null) d.setDbName(r.dbName());
        if (r.instanceName() != null) d.setInstanceName(r.instanceName());
        if (isCreate || r.engine() != null) d.setEngine(r.engine());
        if (r.engineVersion() != null) d.setEngineVersion(r.engineVersion());
        if (r.edition() != null) d.setEdition(r.edition());
        if (r.host() != null) d.setHost(r.host());
        if (r.port() != null) d.setPort(r.port());
        if (r.deploymentModel() != null) d.setDeploymentModel(r.deploymentModel());
        if (r.storageEngine() != null) d.setStorageEngine(r.storageEngine());
        if (r.currentSizeGb() != null) d.setCurrentSizeGb(r.currentSizeGb());
        if (r.maxSizeGb() != null) d.setMaxSizeGb(r.maxSizeGb());
        if (r.authMethod() != null) d.setAuthMethod(r.authMethod());
        if (r.connectionStringTemplate() != null) d.setConnectionStringTemplate(r.connectionStringTemplate());
        if (r.encryptionAtRest() != null) d.setEncryptionAtRest(r.encryptionAtRest());
        if (r.encryptionInTransit() != null) d.setEncryptionInTransit(r.encryptionInTransit());
        if (r.backupSchedule() != null) d.setBackupSchedule(r.backupSchedule());
        if (r.retentionDays() != null) d.setRetentionDays(r.retentionDays());
        if (r.rpoMinutes() != null) d.setRpoMinutes(r.rpoMinutes());
        if (r.rtoMinutes() != null) d.setRtoMinutes(r.rtoMinutes());
        if (r.vaultSecretPath() != null) d.setVaultSecretPath(r.vaultSecretPath());

        // Health Check fields
        if (r.dbMonitoringUsername() != null) d.setDbMonitoringUsername(r.dbMonitoringUsername());
        if (r.dbTopology() != null) d.setDbTopology(r.dbTopology());
        if (r.dbClusterName() != null) d.setDbClusterName(r.dbClusterName());
        if (r.dbRoleInCluster() != null) d.setDbRoleInCluster(r.dbRoleInCluster());
        if (r.dbExpectedClusterSize() != null) d.setDbExpectedClusterSize(r.dbExpectedClusterSize());
        if (r.dbMonitoringPassword() != null) {
            d.setDbMonitoringPasswordEncrypted(
                    r.dbMonitoringPassword().isEmpty() ? null
                            : mfaService.encryptSecret(r.dbMonitoringPassword()));
        }
    }

    /**
     * Build {@link DatabaseClusterConfig} cho Health Check Agent.
     *
     * Nếu CI có {@code db_cluster_name} → gom tất cả các DB CI cùng cluster_name
     * (cùng engine) thành cluster. Nếu null → standalone (1 node).
     */
    @Transactional(readOnly = true)
    public DatabaseClusterConfig getClusterConfig(Long id) {
        CiDatabase seed = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("database", id));
        if (seed.getDbMonitoringUsername() == null
                || seed.getDbMonitoringPasswordEncrypted() == null
                || seed.getHost() == null) {
            return null;
        }

        // Decrypt password (chỉ giữ trong memory, không trả qua response)
        String password = mfaService.decryptSecret(seed.getDbMonitoringPasswordEncrypted());

        // Tập hợp nodes
        List<CiDatabase> members = new ArrayList<>();
        if (seed.getDbClusterName() != null && !seed.getDbClusterName().isBlank()) {
            // Gom tất cả CI cùng cluster_name + cùng engine
            members.addAll(repo.findAll().stream()
                    .filter(c -> c.getDeletedAt() == null)
                    .filter(c -> seed.getDbClusterName().equals(c.getDbClusterName()))
                    .filter(c -> seed.getEngine().equals(c.getEngine()))
                    .toList());
        }
        if (members.isEmpty()) {
            members.add(seed);
        }

        // Build node list
        List<DatabaseClusterNode> nodes = new ArrayList<>();
        for (CiDatabase m : members) {
            if (m.getHost() == null) continue;
            nodes.add(new DatabaseClusterNode(
                    m.getHost(),
                    m.getPort(),
                    m.getDbName(),
                    m.getInstanceName(),
                    m.getDbRoleInCluster(),
                    m.getName()
            ));
        }

        String dbType = mapEngineToAgentDbType(seed.getEngine());
        String topology = seed.getDbTopology() != null ? seed.getDbTopology()
                : defaultTopologyFor(dbType, nodes.size());

        return new DatabaseClusterConfig(
                dbType,
                topology,
                seed.getDbClusterName() != null ? seed.getDbClusterName() : seed.getCode(),
                seed.getEnvironment() != null ? seed.getEnvironment().name().toLowerCase() : "production",
                seed.getDbExpectedClusterSize() != null ? seed.getDbExpectedClusterSize() : nodes.size(),
                nodes,
                seed.getDbMonitoringUsername(),
                password
        );
    }

    private static String mapEngineToAgentDbType(String engine) {
        if (engine == null) return "postgresql";
        return switch (engine.toUpperCase()) {
            case "ORACLE" -> "oracle";
            case "MYSQL" -> "mysql";
            case "MARIADB" -> "mariadb";
            default -> "postgresql";
        };
    }

    private static String defaultTopologyFor(String dbType, int nodeCount) {
        if (nodeCount <= 1) {
            return switch (dbType) {
                case "oracle" -> "oracle_standalone";
                case "mysql" -> "mysql_standalone";
                case "mariadb" -> "mariadb_standalone";
                default -> "pg_standalone";
            };
        }
        return "unknown"; // agent sẽ tự detect
    }

    /** Snapshot config cho Health Check Agent — password đã decrypt, KHÔNG log, KHÔNG trả response. */
    public record DatabaseClusterConfig(
            String dbType,
            String topology,
            String clusterName,
            String environment,
            int expectedNodeCount,
            List<DatabaseClusterNode> nodes,
            String monitoringUsername,
            String monitoringPassword
    ) {}

    public record DatabaseClusterNode(
            String host,
            Integer port,
            String database,
            String instanceName,
            String role,
            String nodeName
    ) {}
}
