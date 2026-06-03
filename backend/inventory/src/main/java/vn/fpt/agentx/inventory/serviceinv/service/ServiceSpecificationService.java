package vn.fpt.agentx.inventory.serviceinv.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.serviceinv.dto.ServiceSpecificationRequest;
import vn.fpt.agentx.inventory.serviceinv.dto.ServiceSpecificationResponse;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceSpecification;
import vn.fpt.agentx.inventory.serviceinv.repository.ServiceSpecificationRepository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ServiceSpecificationService {

    private final ServiceSpecificationRepository repo;

    @Transactional(readOnly = true)
    public Page<ServiceSpecificationResponse> search(
            String q, ServiceSpecification.SpecType type, Boolean isActive, Pageable pageable) {
        Specification<ServiceSpecification> spec = (root, query, cb) -> cb.isNull(root.get("deletedAt"));
        if (q != null && !q.isBlank()) {
            String like = "%" + q.toLowerCase() + "%";
            spec = spec.and((r, qy, cb) -> cb.or(
                    cb.like(cb.lower(r.get("code")), like),
                    cb.like(cb.lower(r.get("name")), like),
                    cb.like(cb.lower(r.get("category")), like)
            ));
        }
        if (type != null) {
            spec = spec.and((r, qy, cb) -> cb.equal(r.get("specType"), type));
        }
        if (isActive != null) {
            spec = spec.and((r, qy, cb) -> cb.equal(r.get("isActive"), isActive));
        }
        return repo.findAll(spec, pageable).map(ServiceSpecificationResponse::from);
    }

    @Transactional(readOnly = true)
    public ServiceSpecificationResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(ServiceSpecificationResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("service_specification", id));
    }

    @Transactional
    public ServiceSpecificationResponse create(ServiceSpecificationRequest req) {
        if (repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("service.spec.error.code_duplicate");
        }
        ServiceSpecification s = new ServiceSpecification();
        applyFields(s, req);
        s = repo.save(s);
        return ServiceSpecificationResponse.from(s);
    }

    @Transactional
    public ServiceSpecificationResponse update(Long id, ServiceSpecificationRequest req) {
        ServiceSpecification s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("service_specification", id));
        if (!s.getCode().equals(req.code()) && repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("service.spec.error.code_duplicate");
        }
        applyFields(s, req);
        return ServiceSpecificationResponse.from(repo.save(s));
    }

    @Transactional
    public void softDelete(Long id) {
        ServiceSpecification s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("service_specification", id));
        s.setDeletedAt(Instant.now());
        repo.save(s);
    }

    private void applyFields(ServiceSpecification s, ServiceSpecificationRequest r) {
        s.setCode(r.code());
        s.setName(r.name());
        s.setDescription(r.description());
        s.setSpecType(r.specType());
        s.setCategory(r.category());
        if (r.versionLabel() != null) s.setVersionLabel(r.versionLabel());
        if (r.isBundle() != null) s.setIsBundle(r.isBundle());
        s.setCharacteristicsSchema(r.characteristicsSchema() != null ? r.characteristicsSchema() : new HashMap<>());
        s.setDefaultSlaTargetPct(r.defaultSlaTargetPct());
        if (r.isActive() != null) s.setIsActive(r.isActive());
        s.setTags(r.tags() != null ? new ArrayList<>(r.tags()) : new ArrayList<>());
    }

    /** Helper for ServiceInventoryService: get raw entity (or empty optional). */
    @Transactional(readOnly = true)
    public List<ServiceSpecificationResponse> findActiveByType(ServiceSpecification.SpecType type) {
        return repo.findAll((r, q, cb) -> cb.and(
                cb.isNull(r.get("deletedAt")),
                cb.isTrue(r.get("isActive")),
                cb.equal(r.get("specType"), type)
        )).stream().map(ServiceSpecificationResponse::from).toList();
    }
}
