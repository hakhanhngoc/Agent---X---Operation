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
import vn.fpt.agentx.inventory.dto.cloudresource.CiCloudResourceCreateRequest;
import vn.fpt.agentx.inventory.dto.cloudresource.CiCloudResourceResponse;
import vn.fpt.agentx.inventory.dto.cloudresource.CiCloudResourceUpdateRequest;
import vn.fpt.agentx.inventory.entity.*;
import vn.fpt.agentx.inventory.repository.CiCloudResourceRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CiCloudResourceService {

    private final CiCloudResourceRepository repo;
    private final CiRepository ciRepo;
    private final TagService tagService;

    @Transactional(readOnly = true)
    public Page<CiCloudResourceResponse> search(CiSearchFilter filter, Pageable pageable) {
        Specification<CiCloudResource> spec = CiSpecifications.all(
                CiSpecifications.<CiCloudResource>notDeleted(),
                CiSpecifications.<CiCloudResource>status(filter.statuses()),
                CiSpecifications.<CiCloudResource>environment(filter.environments()),
                CiSpecifications.<CiCloudResource>criticality(filter.criticality()),
                CiSpecifications.<CiCloudResource>ownedBy(filter.ownerId()),
                CiSpecifications.<CiCloudResource>tagNames(filter.tags()),
                CiSpecifications.<CiCloudResource>fullText(filter.q())
        );
        return repo.findAll(spec, pageable).map(CiCloudResourceResponse::from);
    }

    @Transactional(readOnly = true)
    public CiCloudResourceResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(CiCloudResourceResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("cloud-resource", id));
    }

    @Transactional
    public CiCloudResourceResponse create(CiCloudResourceCreateRequest r) {
        if (ciRepo.existsByCodeAndDeletedAtIsNull(r.code())) {
            throw new DuplicateResourceException("ci.error.code_duplicate");
        }
        CiCloudResource e = new CiCloudResource();
        e.setCode(r.code());
        applyCommon(e, r.name(), r.description(), r.status(), r.environment(),
                r.businessCriticality(), r.technicalOwnerId(), r.businessOwnerId(),
                r.vendor(), r.vendorContact(), r.goLiveDate(), r.warrantyExpiryDate(),
                r.costMonthly(), r.extraAttributes());
        applyFields(e, r);
        if (r.tags() != null) e.setTags(tagService.resolveOrCreate(r.tags()));
        return CiCloudResourceResponse.from(repo.save(e));
    }

    @Transactional
    public CiCloudResourceResponse update(Long id, CiCloudResourceUpdateRequest r) {
        CiCloudResource e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("cloud-resource", id));
        applyCommon(e, r.name(), r.description(), r.status(), r.environment(),
                r.businessCriticality(), r.technicalOwnerId(), r.businessOwnerId(),
                r.vendor(), r.vendorContact(), r.goLiveDate(), r.warrantyExpiryDate(),
                r.costMonthly(), r.extraAttributes());
        applyFieldsUpdate(e, r);
        if (r.tags() != null) e.setTags(tagService.resolveOrCreate(r.tags()));
        return CiCloudResourceResponse.from(repo.save(e));
    }

    @Transactional
    public void softDelete(Long id) {
        CiCloudResource e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("cloud-resource", id));
        e.setDeletedAt(Instant.now());
        repo.save(e);
    }

    private void applyCommon(CiCloudResource e, String name, String description, CiStatus status,
                             Environment env, BusinessCriticality crit,
                             Long tech, Long biz, String vendor, String vendorContact,
                             LocalDate goLive, LocalDate warranty, BigDecimal cost,
                             Map<String, Object> extra) {
        if (name != null) e.setName(name);
        if (description != null) e.setDescription(description);
        if (status != null) e.setStatus(status);
        if (env != null) e.setEnvironment(env);
        if (crit != null) e.setBusinessCriticality(crit);
        if (tech != null) e.setTechnicalOwnerId(tech);
        if (biz != null) e.setBusinessOwnerId(biz);
        if (vendor != null) e.setVendor(vendor);
        if (vendorContact != null) e.setVendorContact(vendorContact);
        if (goLive != null) e.setGoLiveDate(goLive);
        if (warranty != null) e.setWarrantyExpiryDate(warranty);
        if (cost != null) e.setCostMonthly(cost);
        if (extra != null) e.setExtraAttributes(new HashMap<>(extra));
    }

    private void applyFields(CiCloudResource e, CiCloudResourceCreateRequest r) {
        e.setProvider(r.provider());
        e.setResourceKind(r.resourceKind());
        e.setRegion(r.region());
        e.setAccountId(r.accountId());
        e.setResourceId(r.resourceId());
        e.setInstanceType(r.instanceType());
        e.setState(r.state());
        if (r.costCurrency() != null) e.setCostCurrency(r.costCurrency());
        if (r.tagsJson() != null) e.setTagsJson(new HashMap<>(r.tagsJson()));
        e.setLastSyncedAt(r.lastSyncedAt());
    }

    private void applyFieldsUpdate(CiCloudResource e, CiCloudResourceUpdateRequest r) {
        if (r.provider() != null) e.setProvider(r.provider());
        if (r.resourceKind() != null) e.setResourceKind(r.resourceKind());
        if (r.region() != null) e.setRegion(r.region());
        if (r.accountId() != null) e.setAccountId(r.accountId());
        if (r.resourceId() != null) e.setResourceId(r.resourceId());
        if (r.instanceType() != null) e.setInstanceType(r.instanceType());
        if (r.state() != null) e.setState(r.state());
        if (r.costCurrency() != null) e.setCostCurrency(r.costCurrency());
        if (r.tagsJson() != null) e.setTagsJson(new HashMap<>(r.tagsJson()));
        if (r.lastSyncedAt() != null) e.setLastSyncedAt(r.lastSyncedAt());
    }
}
