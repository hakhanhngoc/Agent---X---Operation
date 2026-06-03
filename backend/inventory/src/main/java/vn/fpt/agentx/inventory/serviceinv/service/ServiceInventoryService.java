package vn.fpt.agentx.inventory.serviceinv.service;

import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.serviceinv.dto.*;
import vn.fpt.agentx.inventory.serviceinv.entity.*;
import vn.fpt.agentx.inventory.serviceinv.lifecycle.ServiceLifecycleStateMachine;
import vn.fpt.agentx.inventory.serviceinv.repository.*;

import java.time.Instant;
import java.util.*;

/**
 * Service Inventory — CRUD instance + link CI + parent-child + state transition + tree.
 * Health aggregate ở {@link ServiceHealthService}; SLA roll-up sẽ ở job background sau.
 */
@Service
@RequiredArgsConstructor
public class ServiceInventoryService {

    private final ServiceInstanceRepository repo;
    private final ServiceSpecificationRepository specRepo;
    private final ServiceCiLinkRepository linkRepo;
    private final ServiceRelationshipRepository relRepo;
    private final ServiceStateHistoryRepository stateHistoryRepo;
    private final CiRepository ciRepo;
    private final ApplicationEventPublisher events;

    // ---------------- CRUD ----------------

    @Transactional(readOnly = true)
    public Page<ServiceResponse> search(ServiceSearchFilter f, Pageable pageable) {
        Specification<ServiceInstance> spec = (root, query, cb) -> cb.isNull(root.get("deletedAt"));
        if (f != null) {
            if (f.q() != null && !f.q().isBlank()) {
                String like = "%" + f.q().toLowerCase() + "%";
                spec = spec.and((r, q, cb) -> cb.or(
                        cb.like(cb.lower(r.get("code")), like),
                        cb.like(cb.lower(r.get("name")), like),
                        cb.like(cb.lower(r.get("customerName")), like)
                ));
            }
            if (f.types() != null && !f.types().isEmpty()) {
                spec = spec.and((r, q, cb) -> r.get("serviceType").in(f.types()));
            }
            if (f.states() != null && !f.states().isEmpty()) {
                spec = spec.and((r, q, cb) -> r.get("state").in(f.states()));
            }
            if (f.criticalities() != null && !f.criticalities().isEmpty()) {
                spec = spec.and((r, q, cb) -> r.get("businessCriticality").in(f.criticalities()));
            }
            if (f.healthStatuses() != null && !f.healthStatuses().isEmpty()) {
                spec = spec.and((r, q, cb) -> r.get("healthStatus").in(f.healthStatuses()));
            }
            if (f.customer() != null && !f.customer().isBlank()) {
                String like = "%" + f.customer().toLowerCase() + "%";
                spec = spec.and((r, q, cb) -> cb.like(cb.lower(r.get("customerName")), like));
            }
            if (f.specificationId() != null) {
                spec = spec.and((r, q, cb) -> cb.equal(r.get("specificationId"), f.specificationId()));
            }
            if (f.ciId() != null) {
                final Long ciId = f.ciId();
                spec = spec.and((r, q, cb) -> {
                    var sub = q.subquery(Long.class);
                    var link = sub.from(ServiceCiLink.class);
                    sub.select(link.get("serviceId"))
                       .where(cb.and(
                               cb.equal(link.get("ciId"), ciId),
                               cb.isNull(link.get("deletedAt"))
                       ));
                    return r.get("id").in(sub);
                });
            }
        }
        return repo.findAll(spec, pageable).map(s -> ServiceResponse.from(s, lookupSpecCode(s.getSpecificationId())));
    }

    @Transactional(readOnly = true)
    public ServiceResponse getById(Long id) {
        ServiceInstance s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("service", id));
        return ServiceResponse.from(s, lookupSpecCode(s.getSpecificationId()));
    }

    @Transactional
    public ServiceResponse create(ServiceRequest req) {
        if (repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("service.error.code_duplicate");
        }
        ServiceInstance s = new ServiceInstance();
        applyFields(s, req);
        validateSpec(s);
        s = repo.save(s);

        // emit SERVICE_CREATED
        events.publishEvent(DomainEvent.of(
                DomainEventTypes.SERVICE_CREATED, "service", s.getId(),
                DomainEvent.Severity.INFO,
                Map.of("code", s.getCode(), "name", s.getName(), "type", s.getServiceType().name()),
                SecurityUtils.currentUserId()
        ));
        return ServiceResponse.from(s, lookupSpecCode(s.getSpecificationId()));
    }

    @Transactional
    public ServiceResponse update(Long id, ServiceRequest req) {
        ServiceInstance s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("service", id));
        if (!s.getCode().equals(req.code()) && repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("service.error.code_duplicate");
        }
        applyFields(s, req);
        validateSpec(s);
        return ServiceResponse.from(repo.save(s), lookupSpecCode(s.getSpecificationId()));
    }

    @Transactional
    public void softDelete(Long id) {
        ServiceInstance s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("service", id));
        s.setDeletedAt(Instant.now());
        repo.save(s);
    }

    private void applyFields(ServiceInstance s, ServiceRequest r) {
        s.setCode(r.code());
        s.setName(r.name());
        s.setDescription(r.description());
        s.setServiceType(r.serviceType());
        s.setSpecificationId(r.specificationId());
        s.setCustomerName(r.customerName());
        s.setCustomerRef(r.customerRef());
        s.setBusinessCriticality(r.businessCriticality());
        s.setSlaTargetPct(r.slaTargetPct());
        s.setStartDate(r.startDate());
        s.setEndDate(r.endDate());
        s.setTechnicalOwnerId(r.technicalOwnerId());
        s.setBusinessOwnerId(r.businessOwnerId());
        s.setCharacteristics(r.characteristics() != null ? r.characteristics() : new HashMap<>());
        s.setTags(r.tags() != null ? new ArrayList<>(r.tags()) : new ArrayList<>());
        s.setNotes(r.notes());
    }

    /** Spec type phải match service type khi có spec link. */
    private void validateSpec(ServiceInstance s) {
        if (s.getSpecificationId() == null) return;
        ServiceSpecification spec = specRepo.findByIdAndDeletedAtIsNull(s.getSpecificationId())
                .orElseThrow(() -> ResourceNotFoundException.byId("service_specification", s.getSpecificationId()));
        if (spec.getSpecType() != ServiceSpecification.SpecType.valueOf(s.getServiceType().name())) {
            throw new BusinessException("service.error.spec_type_mismatch");
        }
    }

    private String lookupSpecCode(Long specId) {
        if (specId == null) return null;
        return specRepo.findById(specId).map(ServiceSpecification::getCode).orElse(null);
    }

    // ---------------- Link Service × CI ----------------

    @Transactional(readOnly = true)
    public List<ServiceCiLinkResponse> listCis(Long serviceId) {
        ensureExists(serviceId);
        List<ServiceCiLink> links = linkRepo.findAllByServiceIdAndDeletedAtIsNull(serviceId);
        if (links.isEmpty()) return List.of();
        Set<Long> ciIds = new HashSet<>();
        for (ServiceCiLink l : links) ciIds.add(l.getCiId());
        Map<Long, Ci> cisById = new HashMap<>();
        for (Ci c : ciRepo.findAllById(ciIds)) cisById.put(c.getId(), c);
        List<ServiceCiLinkResponse> out = new ArrayList<>(links.size());
        for (ServiceCiLink l : links) {
            Ci c = cisById.get(l.getCiId());
            out.add(new ServiceCiLinkResponse(
                    l.getId(), l.getServiceId(), l.getCiId(),
                    c == null ? null : c.getCode(),
                    c == null ? null : c.getName(),
                    c == null ? null : c.getResourceType(),
                    l.getRole(), l.getNotes(), l.getCreatedAt()
            ));
        }
        return out;
    }

    @Transactional
    public ServiceCiLinkResponse linkCi(Long serviceId, ServiceCiLinkRequest req) {
        ensureExists(serviceId);
        Ci ci = ciRepo.findByIdAndDeletedAtIsNull(req.ciId())
                .orElseThrow(() -> ResourceNotFoundException.byId("ci", req.ciId()));
        ServiceCiLink.Role role = req.role() != null ? req.role() : ServiceCiLink.Role.USES;
        // Idempotent: nếu link đã tồn tại với cùng role → trả về luôn
        Optional<ServiceCiLink> existing = linkRepo.findByServiceIdAndCiIdAndRoleAndDeletedAtIsNull(serviceId, req.ciId(), role);
        if (existing.isPresent()) {
            ServiceCiLink l = existing.get();
            return new ServiceCiLinkResponse(
                    l.getId(), l.getServiceId(), l.getCiId(),
                    ci.getCode(), ci.getName(), ci.getResourceType(),
                    l.getRole(), l.getNotes(), l.getCreatedAt()
            );
        }
        ServiceCiLink l = new ServiceCiLink();
        l.setServiceId(serviceId);
        l.setCiId(req.ciId());
        l.setRole(role);
        l.setNotes(req.notes());
        l = linkRepo.save(l);
        return new ServiceCiLinkResponse(
                l.getId(), l.getServiceId(), l.getCiId(),
                ci.getCode(), ci.getName(), ci.getResourceType(),
                l.getRole(), l.getNotes(), l.getCreatedAt()
        );
    }

    @Transactional
    public void unlinkCi(Long serviceId, Long linkId) {
        ServiceCiLink l = linkRepo.findById(linkId)
                .orElseThrow(() -> ResourceNotFoundException.byId("service_ci_link", linkId));
        if (!l.getServiceId().equals(serviceId)) {
            throw new BusinessException("service.error.link_not_belong");
        }
        l.setDeletedAt(Instant.now());
        linkRepo.save(l);
    }

    // ---------------- Service × Service relationship ----------------

    @Transactional
    public void linkChild(Long parentId, ServiceRelationshipRequest req) {
        ensureExists(parentId);
        ensureExists(req.childId());
        if (parentId.equals(req.childId())) {
            throw new BusinessException("service.error.rel_self");
        }
        ServiceRelationship.RelationType type = req.relationType() != null
                ? req.relationType()
                : ServiceRelationship.RelationType.COMPOSED_OF;

        // Cycle detection: parent không được là descendant của child
        List<Long> ancestorsOfParent = relRepo.findAllAncestorIds(parentId);
        if (ancestorsOfParent.contains(req.childId())) {
            throw new BusinessException("service.error.rel_cycle");
        }
        // Idempotent
        if (relRepo.findByParentIdAndChildIdAndRelationType(parentId, req.childId(), type).isPresent()) {
            return;
        }
        ServiceRelationship r = new ServiceRelationship();
        r.setParentId(parentId);
        r.setChildId(req.childId());
        r.setRelationType(type);
        relRepo.save(r);
    }

    @Transactional
    public void unlinkChild(Long parentId, Long childId, ServiceRelationship.RelationType type) {
        ServiceRelationship.RelationType resolved = type != null ? type : ServiceRelationship.RelationType.COMPOSED_OF;
        relRepo.findByParentIdAndChildIdAndRelationType(parentId, childId, resolved)
                .ifPresent(relRepo::delete);
    }

    /** Tree từ 1 node — flatten recursive CTE rồi rebuild thành nested structure. */
    @Transactional(readOnly = true)
    public ServiceTreeNode getTree(Long rootId) {
        ServiceInstance root = repo.findByIdAndDeletedAtIsNull(rootId)
                .orElseThrow(() -> ResourceNotFoundException.byId("service", rootId));
        return buildTreeNode(root, 0, new HashSet<>());
    }

    private ServiceTreeNode buildTreeNode(ServiceInstance current, int depth, Set<Long> visited) {
        if (depth > 10 || visited.contains(current.getId())) {
            return new ServiceTreeNode(current.getId(), current.getCode(), current.getName(),
                    current.getServiceType(), current.getState(), current.getHealthStatus(), depth, List.of());
        }
        visited.add(current.getId());
        List<ServiceRelationship> rels = relRepo.findAllByParentId(current.getId());
        List<ServiceTreeNode> children = new ArrayList<>();
        for (ServiceRelationship r : rels) {
            repo.findByIdAndDeletedAtIsNull(r.getChildId())
                    .ifPresent(child -> children.add(buildTreeNode(child, depth + 1, visited)));
        }
        return new ServiceTreeNode(current.getId(), current.getCode(), current.getName(),
                current.getServiceType(), current.getState(), current.getHealthStatus(), depth, children);
    }

    // ---------------- State machine ----------------

    @Transactional(readOnly = true)
    public Set<ServiceInstance.State> nextStates(Long serviceId) {
        ServiceInstance s = repo.findByIdAndDeletedAtIsNull(serviceId)
                .orElseThrow(() -> ResourceNotFoundException.byId("service", serviceId));
        return ServiceLifecycleStateMachine.nextStates(s.getState());
    }

    @Transactional
    public ServiceResponse transition(Long serviceId, ServiceTransitionRequest req, boolean isAdmin) {
        ServiceInstance s = repo.findByIdAndDeletedAtIsNull(serviceId)
                .orElseThrow(() -> ResourceNotFoundException.byId("service", serviceId));
        boolean force = Boolean.TRUE.equals(req.force());
        if (force && !isAdmin) {
            throw new BusinessException("service.error.force_admin_only");
        }
        ServiceInstance.State from = s.getState();
        ServiceInstance.State to = req.toState();
        if (!force && !ServiceLifecycleStateMachine.isAllowed(from, to)) {
            throw new BusinessException("service.error.transition_not_allowed", from.name(), to.name());
        }
        s.setState(to);
        s = repo.save(s);

        ServiceStateHistory h = new ServiceStateHistory();
        h.setServiceId(s.getId());
        h.setFromState(from);
        h.setToState(to);
        h.setReason(req.reason());
        h.setOccurredBy(SecurityUtils.currentUserId());
        h.setForced(force);
        stateHistoryRepo.save(h);

        events.publishEvent(DomainEvent.of(
                DomainEventTypes.SERVICE_STATE_CHANGED, "service", s.getId(),
                from == ServiceInstance.State.ACTIVE && to != ServiceInstance.State.ACTIVE
                        ? DomainEvent.Severity.WARNING
                        : DomainEvent.Severity.INFO,
                Map.of(
                        "code", s.getCode(),
                        "name", s.getName(),
                        "from", from.name(),
                        "to", to.name(),
                        "forced", force
                ),
                SecurityUtils.currentUserId()
        ));
        return ServiceResponse.from(s, lookupSpecCode(s.getSpecificationId()));
    }

    @Transactional(readOnly = true)
    public List<ServiceStateHistoryResponse> getStateHistory(Long serviceId) {
        ensureExists(serviceId);
        return stateHistoryRepo.findAllByServiceIdOrderByOccurredAtDesc(serviceId).stream()
                .map(ServiceStateHistoryResponse::from)
                .toList();
    }

    // ---------------- Services using a CI ----------------

    @Transactional(readOnly = true)
    public List<ServiceResponse> findServicesUsingCi(Long ciId) {
        return repo.findServicesUsingCi(ciId).stream()
                .map(s -> ServiceResponse.from(s, lookupSpecCode(s.getSpecificationId())))
                .toList();
    }

    // ---------------- Internals ----------------

    private void ensureExists(Long serviceId) {
        if (!repo.findByIdAndDeletedAtIsNull(serviceId).isPresent()) {
            throw ResourceNotFoundException.byId("service", serviceId);
        }
    }
}
