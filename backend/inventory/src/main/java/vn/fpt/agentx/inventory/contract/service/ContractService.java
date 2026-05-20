package vn.fpt.agentx.inventory.contract.service;

import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.contract.dto.ContractRequest;
import vn.fpt.agentx.inventory.contract.dto.ContractResponse;
import vn.fpt.agentx.inventory.contract.dto.ContractSearchFilter;
import vn.fpt.agentx.inventory.contract.entity.Contract;
import vn.fpt.agentx.inventory.contract.repository.ContractRepository;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.repository.CiRepository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ContractService {

    private final ContractRepository repo;
    private final CiRepository ciRepo;
    private final ApplicationEventPublisher events;

    @Transactional(readOnly = true)
    public Page<ContractResponse> search(ContractSearchFilter f, Pageable pageable) {
        Specification<Contract> spec = (root, query, cb) -> cb.isNull(root.get("deletedAt"));
        if (f != null) {
            if (f.q() != null && !f.q().isBlank()) {
                String like = "%" + f.q().toLowerCase() + "%";
                spec = spec.and((r, q, cb) -> cb.or(
                        cb.like(cb.lower(r.get("code")), like),
                        cb.like(cb.lower(r.get("title")), like),
                        cb.like(cb.lower(r.get("vendor")), like),
                        cb.like(cb.lower(r.get("contractNo")), like)
                ));
            }
            if (f.vendor() != null && !f.vendor().isBlank()) {
                spec = spec.and((r, q, cb) -> cb.equal(cb.lower(r.get("vendor")), f.vendor().toLowerCase()));
            }
            if (f.types() != null && !f.types().isEmpty()) {
                spec = spec.and((r, q, cb) -> r.get("contractType").in(f.types()));
            }
            if (f.statuses() != null && !f.statuses().isEmpty()) {
                spec = spec.and((r, q, cb) -> r.get("status").in(f.statuses()));
            }
            if (f.ownerId() != null) {
                spec = spec.and((r, q, cb) -> cb.equal(r.get("ownerId"), f.ownerId()));
            }
            if (f.expiringWithinDays() != null && f.expiringWithinDays() > 0) {
                LocalDate threshold = LocalDate.now().plusDays(f.expiringWithinDays());
                spec = spec.and((r, q, cb) -> cb.lessThanOrEqualTo(r.get("endDate"), threshold));
            }
            if (f.ciId() != null) {
                spec = spec.and((r, q, cb) -> {
                    var join = r.join("linkedCis", jakarta.persistence.criteria.JoinType.INNER);
                    return cb.equal(join.get("id"), f.ciId());
                });
            }
        }
        return repo.findAll(spec, pageable).map(ContractResponse::from);
    }

    @Transactional(readOnly = true)
    public ContractResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(ContractResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("contract", id));
    }

    @Transactional
    public ContractResponse create(ContractRequest req) {
        if (repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("contract.error.code_duplicate");
        }
        Contract c = new Contract();
        applyFields(c, req);
        applyLinkedCis(c, req.linkedCiIds());
        c = repo.save(c);
        return ContractResponse.from(c);
    }

    @Transactional
    public ContractResponse update(Long id, ContractRequest req) {
        Contract c = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("contract", id));
        if (!c.getCode().equals(req.code()) && repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("contract.error.code_duplicate");
        }
        applyFields(c, req);
        if (req.linkedCiIds() != null) applyLinkedCis(c, req.linkedCiIds());
        return ContractResponse.from(repo.save(c));
    }

    @Transactional
    public void softDelete(Long id) {
        Contract c = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("contract", id));
        c.setDeletedAt(Instant.now());
        repo.save(c);
    }

    private void applyFields(Contract c, ContractRequest r) {
        c.setCode(r.code());
        c.setTitle(r.title());
        c.setVendor(r.vendor());
        c.setVendorContact(r.vendorContact());
        c.setContractNo(r.contractNo());
        c.setContractType(r.contractType());
        c.setStartDate(r.startDate());
        c.setEndDate(r.endDate());
        if (r.autoRenew() != null) c.setAutoRenew(r.autoRenew());
        if (r.renewalNoticeDays() != null) c.setRenewalNoticeDays(r.renewalNoticeDays());
        c.setValue(r.value());
        if (r.currency() != null) c.setCurrency(r.currency());
        c.setPaymentTerms(r.paymentTerms());
        c.setAttachmentUrl(r.attachmentUrl());
        c.setNotes(r.notes());
        c.setOwnerId(r.ownerId());
        if (r.status() != null) c.setStatus(r.status());
    }

    private void applyLinkedCis(Contract c, Set<Long> ciIds) {
        if (ciIds == null) { c.setLinkedCis(new HashSet<>()); return; }
        Set<Ci> linked = new HashSet<>(ciRepo.findAllById(ciIds));
        c.setLinkedCis(linked);
    }
}
