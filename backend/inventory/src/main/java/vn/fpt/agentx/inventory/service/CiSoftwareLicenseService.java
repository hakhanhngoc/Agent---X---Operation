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
import vn.fpt.agentx.inventory.dto.softwarelicense.CiSoftwareLicenseCreateRequest;
import vn.fpt.agentx.inventory.dto.softwarelicense.CiSoftwareLicenseResponse;
import vn.fpt.agentx.inventory.dto.softwarelicense.CiSoftwareLicenseUpdateRequest;
import vn.fpt.agentx.inventory.entity.*;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiSoftwareLicenseRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CiSoftwareLicenseService {

    private final CiSoftwareLicenseRepository repo;
    private final CiRepository ciRepo;
    private final TagService tagService;

    @Transactional(readOnly = true)
    public Page<CiSoftwareLicenseResponse> search(CiSearchFilter filter, Pageable pageable) {
        Specification<CiSoftwareLicense> spec = CiSpecifications.all(
                CiSpecifications.<CiSoftwareLicense>notDeleted(),
                CiSpecifications.<CiSoftwareLicense>status(filter.statuses()),
                CiSpecifications.<CiSoftwareLicense>environment(filter.environments()),
                CiSpecifications.<CiSoftwareLicense>criticality(filter.criticality()),
                CiSpecifications.<CiSoftwareLicense>ownedBy(filter.ownerId()),
                CiSpecifications.<CiSoftwareLicense>tagNames(filter.tags()),
                CiSpecifications.<CiSoftwareLicense>fullText(filter.q())
        );
        return repo.findAll(spec, pageable).map(CiSoftwareLicenseResponse::from);
    }

    @Transactional(readOnly = true)
    public CiSoftwareLicenseResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(CiSoftwareLicenseResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("software-license", id));
    }

    @Transactional
    public CiSoftwareLicenseResponse create(CiSoftwareLicenseCreateRequest r) {
        if (ciRepo.existsByCodeAndDeletedAtIsNull(r.code())) {
            throw new DuplicateResourceException("ci.error.code_duplicate");
        }
        CiSoftwareLicense e = new CiSoftwareLicense();
        e.setCode(r.code());
        applyCommon(e, r.name(), r.description(), r.status(), r.environment(),
                r.businessCriticality(), r.technicalOwnerId(), r.businessOwnerId(),
                r.vendor(), r.vendorContact(), r.goLiveDate(), r.warrantyExpiryDate(),
                r.costMonthly(), r.extraAttributes());
        applyFields(e, r);
        if (r.tags() != null) e.setTags(tagService.resolveOrCreate(r.tags()));
        return CiSoftwareLicenseResponse.from(repo.save(e));
    }

    @Transactional
    public CiSoftwareLicenseResponse update(Long id, CiSoftwareLicenseUpdateRequest r) {
        CiSoftwareLicense e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("software-license", id));
        applyCommon(e, r.name(), r.description(), r.status(), r.environment(),
                r.businessCriticality(), r.technicalOwnerId(), r.businessOwnerId(),
                r.vendor(), r.vendorContact(), r.goLiveDate(), r.warrantyExpiryDate(),
                r.costMonthly(), r.extraAttributes());
        applyFieldsUpdate(e, r);
        if (r.tags() != null) e.setTags(tagService.resolveOrCreate(r.tags()));
        return CiSoftwareLicenseResponse.from(repo.save(e));
    }

    @Transactional
    public void softDelete(Long id) {
        CiSoftwareLicense e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("software-license", id));
        e.setDeletedAt(Instant.now());
        repo.save(e);
    }

    private void applyCommon(CiSoftwareLicense e, String name, String description, CiStatus status,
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

    private void applyFields(CiSoftwareLicense e, CiSoftwareLicenseCreateRequest r) {
        e.setProduct(r.product());
        e.setLicenseType(r.licenseType());
        e.setLicenseKey(r.licenseKey());
        e.setPublisher(r.publisher());
        e.setSeatsTotal(r.seatsTotal());
        e.setSeatsUsed(r.seatsUsed());
        e.setPurchaseDate(r.purchaseDate());
        e.setActivationDate(r.activationDate());
        e.setExpiryDate(r.expiryDate());
        e.setRenewalDate(r.renewalDate());
        e.setCostTotal(r.costTotal());
        if (r.costCurrency() != null) e.setCostCurrency(r.costCurrency());
        e.setContractNumber(r.contractNumber());
        e.setSupportContact(r.supportContact());
    }

    private void applyFieldsUpdate(CiSoftwareLicense e, CiSoftwareLicenseUpdateRequest r) {
        if (r.product() != null) e.setProduct(r.product());
        if (r.licenseType() != null) e.setLicenseType(r.licenseType());
        if (r.licenseKey() != null) e.setLicenseKey(r.licenseKey());
        if (r.publisher() != null) e.setPublisher(r.publisher());
        if (r.seatsTotal() != null) e.setSeatsTotal(r.seatsTotal());
        if (r.seatsUsed() != null) e.setSeatsUsed(r.seatsUsed());
        if (r.purchaseDate() != null) e.setPurchaseDate(r.purchaseDate());
        if (r.activationDate() != null) e.setActivationDate(r.activationDate());
        if (r.expiryDate() != null) e.setExpiryDate(r.expiryDate());
        if (r.renewalDate() != null) e.setRenewalDate(r.renewalDate());
        if (r.costTotal() != null) e.setCostTotal(r.costTotal());
        if (r.costCurrency() != null) e.setCostCurrency(r.costCurrency());
        if (r.contractNumber() != null) e.setContractNumber(r.contractNumber());
        if (r.supportContact() != null) e.setSupportContact(r.supportContact());
    }
}
