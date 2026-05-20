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
import vn.fpt.agentx.inventory.dto.storage.CiStorageCreateRequest;
import vn.fpt.agentx.inventory.dto.storage.CiStorageResponse;
import vn.fpt.agentx.inventory.dto.storage.CiStorageUpdateRequest;
import vn.fpt.agentx.inventory.entity.*;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;
import vn.fpt.agentx.inventory.repository.CiStorageRepository;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CiStorageService {

    private final CiStorageRepository repo;
    private final CiRepository ciRepo;
    private final TagService tagService;

    @Transactional(readOnly = true)
    public Page<CiStorageResponse> search(CiSearchFilter filter, Pageable pageable) {
        Specification<CiStorage> spec = CiSpecifications.all(
                CiSpecifications.<CiStorage>notDeleted(),
                CiSpecifications.<CiStorage>status(filter.statuses()),
                CiSpecifications.<CiStorage>environment(filter.environments()),
                CiSpecifications.<CiStorage>criticality(filter.criticality()),
                CiSpecifications.<CiStorage>ownedBy(filter.ownerId()),
                CiSpecifications.<CiStorage>tagNames(filter.tags()),
                CiSpecifications.<CiStorage>fullText(filter.q())
        );
        return repo.findAll(spec, pageable).map(CiStorageResponse::from);
    }

    @Transactional(readOnly = true)
    public CiStorageResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(CiStorageResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("storage", id));
    }

    @Transactional
    public CiStorageResponse create(CiStorageCreateRequest r) {
        if (ciRepo.existsByCodeAndDeletedAtIsNull(r.code())) {
            throw new DuplicateResourceException("ci.error.code_duplicate");
        }
        CiStorage e = new CiStorage();
        e.setCode(r.code());
        applyCommon(e, r.name(), r.description(), r.status(), r.environment(),
                r.businessCriticality(), r.technicalOwnerId(), r.businessOwnerId(),
                r.vendor(), r.vendorContact(), r.goLiveDate(), r.warrantyExpiryDate(),
                r.costMonthly(), r.extraAttributes());
        applyFields(e, r);
        if (r.tags() != null) e.setTags(tagService.resolveOrCreate(r.tags()));
        return CiStorageResponse.from(repo.save(e));
    }

    @Transactional
    public CiStorageResponse update(Long id, CiStorageUpdateRequest r) {
        CiStorage e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("storage", id));
        applyCommon(e, r.name(), r.description(), r.status(), r.environment(),
                r.businessCriticality(), r.technicalOwnerId(), r.businessOwnerId(),
                r.vendor(), r.vendorContact(), r.goLiveDate(), r.warrantyExpiryDate(),
                r.costMonthly(), r.extraAttributes());
        applyFieldsUpdate(e, r);
        if (r.tags() != null) e.setTags(tagService.resolveOrCreate(r.tags()));
        return CiStorageResponse.from(repo.save(e));
    }

    @Transactional
    public void softDelete(Long id) {
        CiStorage e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("storage", id));
        e.setDeletedAt(Instant.now());
        repo.save(e);
    }

    private void applyCommon(CiStorage e, String name, String description, CiStatus status,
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

    private void applyFields(CiStorage e, CiStorageCreateRequest r) {
        e.setStorageType(r.storageType());
        e.setModel(r.model());
        e.setSerialNumber(r.serialNumber());
        e.setCapacityTb(r.capacityTb());
        e.setUsedTb(r.usedTb());
        e.setProtocol(r.protocol());
        e.setRaidLevel(r.raidLevel());
        e.setIopsMax(r.iopsMax());
        e.setThroughputMbps(r.throughputMbps());
        e.setMgmtUrl(r.mgmtUrl());
        e.setLocation(r.location());
        e.setInstallDate(r.installDate());
    }

    private void applyFieldsUpdate(CiStorage e, CiStorageUpdateRequest r) {
        if (r.storageType() != null) e.setStorageType(r.storageType());
        if (r.model() != null) e.setModel(r.model());
        if (r.serialNumber() != null) e.setSerialNumber(r.serialNumber());
        if (r.capacityTb() != null) e.setCapacityTb(r.capacityTb());
        if (r.usedTb() != null) e.setUsedTb(r.usedTb());
        if (r.protocol() != null) e.setProtocol(r.protocol());
        if (r.raidLevel() != null) e.setRaidLevel(r.raidLevel());
        if (r.iopsMax() != null) e.setIopsMax(r.iopsMax());
        if (r.throughputMbps() != null) e.setThroughputMbps(r.throughputMbps());
        if (r.mgmtUrl() != null) e.setMgmtUrl(r.mgmtUrl());
        if (r.location() != null) e.setLocation(r.location());
        if (r.installDate() != null) e.setInstallDate(r.installDate());
    }
}
