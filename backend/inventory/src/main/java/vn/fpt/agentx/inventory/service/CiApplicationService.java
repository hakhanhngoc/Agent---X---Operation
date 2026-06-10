package vn.fpt.agentx.inventory.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.dto.application.CiApplicationRequest;
import vn.fpt.agentx.inventory.dto.application.CiApplicationResponse;
import vn.fpt.agentx.inventory.entity.CiApplication;
import vn.fpt.agentx.inventory.entity.CiRelationship;
import vn.fpt.agentx.inventory.entity.CiServer;
import vn.fpt.agentx.inventory.repository.CiApplicationRepository;
import vn.fpt.agentx.inventory.repository.CiRelationshipRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiServerRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class CiApplicationService {

    private final CiApplicationRepository repo;
    private final CiRepository ciRepo;
    private final TagService tagService;
    private final CiServerRepository serverRepo;
    private final CiRelationshipRepository relationshipRepo;

    @Transactional(readOnly = true)
    public Page<CiApplicationResponse> search(CiSearchFilter filter, Pageable pageable) {
        Specification<CiApplication> spec = CiSpecifications.all(
                CiSpecifications.<CiApplication>notDeleted(),
                CiSpecifications.<CiApplication>status(filter.statuses()),
                CiSpecifications.<CiApplication>environment(filter.environments()),
                CiSpecifications.<CiApplication>criticality(filter.criticality()),
                CiSpecifications.<CiApplication>ownedBy(filter.ownerId()),
                CiSpecifications.<CiApplication>tagNames(filter.tags()),
                CiSpecifications.<CiApplication>fullText(filter.q())
        );
        return repo.findAll(spec, pageable).map(CiApplicationResponse::from);
    }

    @Transactional(readOnly = true)
    public CiApplicationResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(CiApplicationResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("application", id));
    }

    /** Entity (chưa map sang Response) — dùng cho ApplicationHealthCheckController
     *  cần đọc field nội bộ như url/host/port. */
    @Transactional(readOnly = true)
    public CiApplication getEntity(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("application", id));
    }

    @Transactional
    public CiApplicationResponse create(CiApplicationRequest req) {
        if (ciRepo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("ci.error.code_duplicate");
        }
        CiApplication a = new CiApplication();
        a.setCode(req.code());
        applyAll(a, req, true);
        if (req.tags() != null) a.setTags(tagService.resolveOrCreate(req.tags()));
        CiApplication saved = repo.save(a);
        ensureRunsOnRelationship(saved);
        return CiApplicationResponse.from(saved);
    }

    @Transactional
    public CiApplicationResponse update(Long id, CiApplicationRequest req) {
        CiApplication a = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("application", id));
        applyAll(a, req, false);
        if (req.tags() != null) a.setTags(tagService.resolveOrCreate(req.tags()));
        CiApplication saved = repo.save(a);
        ensureRunsOnRelationship(saved);
        return CiApplicationResponse.from(saved);
    }

    /**
     * Nếu application có host khớp với 1 CiServer trong CMDB → tự tạo
     * relationship RUNS_ON (app → server). Idempotent: nếu đã tồn tại thì bỏ qua.
     * Khi host khớp nhiều server (vd same IP) → chỉ link server đầu tiên (deterministic by id).
     */
    private void ensureRunsOnRelationship(CiApplication app) {
        String host = app.getHost();
        if (host == null || host.isBlank()) return;

        List<CiServer> matches = serverRepo.findByHostnameOrFqdn(host);
        if (matches.isEmpty()) {
            matches = serverRepo.findByIp(host);
        }
        if (matches.isEmpty()) return;

        Long serverId = matches.stream()
                .map(CiServer::getId)
                .filter(id -> !id.equals(app.getId()))
                .sorted()
                .findFirst()
                .orElse(null);
        if (serverId == null) return;

        if (relationshipRepo.findBySourceCiIdAndTargetCiIdAndRelationshipType(
                app.getId(), serverId, "RUNS_ON").isPresent()) {
            return;
        }
        try {
            CiRelationship r = new CiRelationship();
            r.setSourceCiId(app.getId());
            r.setTargetCiId(serverId);
            r.setRelationshipType("RUNS_ON");
            r.setDescription("Auto-created from application host=" + host);
            r.setCreatedAt(Instant.now());
            relationshipRepo.save(r);
            log.info("auto_runs_on_created app={} server={} host={}", app.getId(), serverId, host);
        } catch (org.springframework.dao.DataIntegrityViolationException ex) {
            // Race condition — another transaction beat us to it. Safe to ignore.
            log.debug("auto_runs_on_race app={} server={}", app.getId(), serverId);
        }
    }

    @Transactional
    public void softDelete(Long id) {
        CiApplication a = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("application", id));
        a.setDeletedAt(Instant.now());
        repo.save(a);
    }

    private void applyAll(CiApplication a, CiApplicationRequest r, boolean isCreate) {
        if (r.name() != null) a.setName(r.name());
        if (r.description() != null) a.setDescription(r.description());
        if (r.status() != null) a.setStatus(r.status());
        if (r.environment() != null) a.setEnvironment(r.environment());
        if (r.businessCriticality() != null) a.setBusinessCriticality(r.businessCriticality());
        if (r.technicalOwnerId() != null) a.setTechnicalOwnerId(r.technicalOwnerId());
        if (r.businessOwnerId() != null) a.setBusinessOwnerId(r.businessOwnerId());
        if (r.vendor() != null) a.setVendor(r.vendor());
        if (r.vendorContact() != null) a.setVendorContact(r.vendorContact());
        if (r.goLiveDate() != null) a.setGoLiveDate(r.goLiveDate());
        if (r.warrantyExpiryDate() != null) a.setWarrantyExpiryDate(r.warrantyExpiryDate());
        if (r.costMonthly() != null) a.setCostMonthly(r.costMonthly());
        if (r.extraAttributes() != null) a.setExtraAttributes(new HashMap<>(r.extraAttributes()));

        if (isCreate || r.appName() != null) a.setAppName(r.appName());
        if (r.version() != null) a.setAppVersion(r.version());
        if (r.appType() != null) a.setAppType(r.appType());
        if (r.url() != null) a.setUrl(r.url());
        if (r.techStack() != null) a.setTechStack(r.techStack());
        if (r.framework() != null) a.setFramework(r.framework());
        if (r.repositoryUrl() != null) a.setRepositoryUrl(r.repositoryUrl());
        if (r.cicdPipelineUrl() != null) a.setCicdPipelineUrl(r.cicdPipelineUrl());
        if (r.userCount() != null) a.setUserCount(r.userCount());
        if (r.slaUptimePercent() != null) a.setSlaUptimePercent(r.slaUptimePercent());
        if (r.licenseType() != null) a.setLicenseType(r.licenseType());
        if (r.licenseCount() != null) a.setLicenseCount(r.licenseCount());
        if (r.licenseExpiryDate() != null) a.setLicenseExpiryDate(r.licenseExpiryDate());
        if (r.licenseCost() != null) a.setLicenseCost(r.licenseCost());
        if (r.department() != null) a.setDepartment(r.department());

        // Deployment identity (V15 + V16) — phục vụ Inventory Discovery 4-key match.
        // Cho phép clear bằng cách gửi chuỗi rỗng (treat "" như null).
        if (r.host() != null) a.setHost(r.host().isBlank() ? null : r.host());
        if (r.port() != null) a.setPort(r.port());
        if (r.installPath() != null) a.setInstallPath(r.installPath().isBlank() ? null : r.installPath());
        if (r.containerName() != null) a.setContainerName(r.containerName().isBlank() ? null : r.containerName());

        // Health check (V17) — Application Agent profile + JSONB config.
        if (r.healthCheckProfile() != null) {
            a.setHealthCheckProfile(r.healthCheckProfile().isBlank() ? null : r.healthCheckProfile());
        }
        if (r.healthCheckConfig() != null) {
            a.setHealthCheckConfig(new HashMap<>(r.healthCheckConfig()));
        }
    }
}
