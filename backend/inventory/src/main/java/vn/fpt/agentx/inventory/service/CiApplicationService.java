package vn.fpt.agentx.inventory.service;

import lombok.RequiredArgsConstructor;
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
import vn.fpt.agentx.inventory.repository.CiApplicationRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.time.Instant;
import java.util.HashMap;

@Service
@RequiredArgsConstructor
public class CiApplicationService {

    private final CiApplicationRepository repo;
    private final CiRepository ciRepo;
    private final TagService tagService;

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

    @Transactional
    public CiApplicationResponse create(CiApplicationRequest req) {
        if (ciRepo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("ci.error.code_duplicate");
        }
        CiApplication a = new CiApplication();
        a.setCode(req.code());
        applyAll(a, req, true);
        if (req.tags() != null) a.setTags(tagService.resolveOrCreate(req.tags()));
        return CiApplicationResponse.from(repo.save(a));
    }

    @Transactional
    public CiApplicationResponse update(Long id, CiApplicationRequest req) {
        CiApplication a = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("application", id));
        applyAll(a, req, false);
        if (req.tags() != null) a.setTags(tagService.resolveOrCreate(req.tags()));
        return CiApplicationResponse.from(repo.save(a));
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
    }
}
