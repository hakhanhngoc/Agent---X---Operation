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
import vn.fpt.agentx.inventory.dto.sslcertificate.CiSslCertificateCreateRequest;
import vn.fpt.agentx.inventory.dto.sslcertificate.CiSslCertificateResponse;
import vn.fpt.agentx.inventory.dto.sslcertificate.CiSslCertificateUpdateRequest;
import vn.fpt.agentx.inventory.entity.*;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;
import vn.fpt.agentx.inventory.repository.CiSslCertificateRepository;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CiSslCertificateService {

    private final CiSslCertificateRepository repo;
    private final CiRepository ciRepo;
    private final TagService tagService;

    @Transactional(readOnly = true)
    public Page<CiSslCertificateResponse> search(CiSearchFilter filter, Pageable pageable) {
        Specification<CiSslCertificate> spec = CiSpecifications.all(
                CiSpecifications.<CiSslCertificate>notDeleted(),
                CiSpecifications.<CiSslCertificate>status(filter.statuses()),
                CiSpecifications.<CiSslCertificate>environment(filter.environments()),
                CiSpecifications.<CiSslCertificate>criticality(filter.criticality()),
                CiSpecifications.<CiSslCertificate>ownedBy(filter.ownerId()),
                CiSpecifications.<CiSslCertificate>tagNames(filter.tags()),
                CiSpecifications.<CiSslCertificate>fullText(filter.q())
        );
        return repo.findAll(spec, pageable).map(CiSslCertificateResponse::from);
    }

    @Transactional(readOnly = true)
    public List<CiSslCertificateResponse> expiringWithinDays(int days) {
        LocalDate cutoff = LocalDate.now().plusDays(days);
        return repo.findByDeletedAtIsNullAndValidToLessThanEqualOrderByValidToAsc(cutoff)
                .stream().map(CiSslCertificateResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public CiSslCertificateResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(CiSslCertificateResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("ssl-certificate", id));
    }

    @Transactional
    public CiSslCertificateResponse create(CiSslCertificateCreateRequest r) {
        if (ciRepo.existsByCodeAndDeletedAtIsNull(r.code())) {
            throw new DuplicateResourceException("ci.error.code_duplicate");
        }
        CiSslCertificate e = new CiSslCertificate();
        e.setCode(r.code());
        applyCommon(e, r.name(), r.description(), r.status(), r.environment(),
                r.businessCriticality(), r.technicalOwnerId(), r.businessOwnerId(),
                r.vendor(), r.vendorContact(), r.goLiveDate(), r.warrantyExpiryDate(),
                r.costMonthly(), r.extraAttributes());
        applyFields(e, r);
        if (r.tags() != null) e.setTags(tagService.resolveOrCreate(r.tags()));
        return CiSslCertificateResponse.from(repo.save(e));
    }

    @Transactional
    public CiSslCertificateResponse update(Long id, CiSslCertificateUpdateRequest r) {
        CiSslCertificate e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("ssl-certificate", id));
        applyCommon(e, r.name(), r.description(), r.status(), r.environment(),
                r.businessCriticality(), r.technicalOwnerId(), r.businessOwnerId(),
                r.vendor(), r.vendorContact(), r.goLiveDate(), r.warrantyExpiryDate(),
                r.costMonthly(), r.extraAttributes());
        applyFieldsUpdate(e, r);
        if (r.tags() != null) e.setTags(tagService.resolveOrCreate(r.tags()));
        return CiSslCertificateResponse.from(repo.save(e));
    }

    @Transactional
    public void softDelete(Long id) {
        CiSslCertificate e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("ssl-certificate", id));
        e.setDeletedAt(Instant.now());
        repo.save(e);
    }

    private void applyCommon(CiSslCertificate e, String name, String description, CiStatus status,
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

    private void applyFields(CiSslCertificate e, CiSslCertificateCreateRequest r) {
        e.setCommonName(r.commonName());
        e.setSan(r.san());
        e.setSanCount(r.sanCount());
        e.setIssuer(r.issuer());
        e.setSerialNumber(r.serialNumber());
        e.setFingerprintSha256(r.fingerprintSha256());
        e.setValidFrom(r.validFrom());
        e.setValidTo(r.validTo());
        e.setKeyAlgorithm(r.keyAlgorithm());
        e.setKeySize(r.keySize());
        e.setSignatureAlgorithm(r.signatureAlgorithm());
        e.setCertChainUrl(r.certChainUrl());
        if (r.autoRenew() != null) e.setAutoRenew(r.autoRenew());
        e.setRenewalProvider(r.renewalProvider());
    }

    private void applyFieldsUpdate(CiSslCertificate e, CiSslCertificateUpdateRequest r) {
        if (r.commonName() != null) e.setCommonName(r.commonName());
        if (r.san() != null) e.setSan(r.san());
        if (r.sanCount() != null) e.setSanCount(r.sanCount());
        if (r.issuer() != null) e.setIssuer(r.issuer());
        if (r.serialNumber() != null) e.setSerialNumber(r.serialNumber());
        if (r.fingerprintSha256() != null) e.setFingerprintSha256(r.fingerprintSha256());
        if (r.validFrom() != null) e.setValidFrom(r.validFrom());
        if (r.validTo() != null) e.setValidTo(r.validTo());
        if (r.keyAlgorithm() != null) e.setKeyAlgorithm(r.keyAlgorithm());
        if (r.keySize() != null) e.setKeySize(r.keySize());
        if (r.signatureAlgorithm() != null) e.setSignatureAlgorithm(r.signatureAlgorithm());
        if (r.certChainUrl() != null) e.setCertChainUrl(r.certChainUrl());
        if (r.autoRenew() != null) e.setAutoRenew(r.autoRenew());
        if (r.renewalProvider() != null) e.setRenewalProvider(r.renewalProvider());
    }
}
