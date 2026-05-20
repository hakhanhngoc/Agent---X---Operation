package vn.fpt.agentx.inventory.rca.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.rca.dto.RunbookRequest;
import vn.fpt.agentx.inventory.rca.dto.RunbookResponse;
import vn.fpt.agentx.inventory.rca.entity.Runbook;
import vn.fpt.agentx.inventory.rca.repository.RunbookRepository;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class RunbookService {

    private final RunbookRepository repo;

    @Transactional(readOnly = true)
    public Page<RunbookResponse> search(String q, String resourceType, Pageable pageable) {
        Specification<Runbook> spec = (root, query, cb) -> cb.isNull(root.get("deletedAt"));
        if (q != null && !q.isBlank()) {
            String like = "%" + q.toLowerCase() + "%";
            spec = spec.and((r, qq, cb) -> cb.or(
                    cb.like(cb.lower(r.get("code")), like),
                    cb.like(cb.lower(r.get("title")), like)));
        }
        if (resourceType != null && !resourceType.isBlank()) {
            spec = spec.and((r, qq, cb) -> cb.equal(r.get("appliesToResourceType"), resourceType));
        }
        return repo.findAll(spec, pageable).map(RunbookResponse::summary);
    }

    @Transactional(readOnly = true)
    public RunbookResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(RunbookResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("runbook", id));
    }

    @Transactional(readOnly = true)
    public List<RunbookResponse> listForResourceType(String resourceType) {
        return repo.findByAppliesToResourceTypeAndDeletedAtIsNullOrderByCodeAsc(resourceType)
                .stream().map(RunbookResponse::summary).toList();
    }

    @Transactional
    public RunbookResponse create(RunbookRequest req) {
        if (repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("runbook.error.code_duplicate");
        }
        Runbook r = new Runbook();
        apply(r, req);
        return RunbookResponse.from(repo.save(r));
    }

    @Transactional
    public RunbookResponse update(Long id, RunbookRequest req) {
        Runbook r = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("runbook", id));
        if (!r.getCode().equals(req.code()) && repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("runbook.error.code_duplicate");
        }
        apply(r, req);
        return RunbookResponse.from(repo.save(r));
    }

    @Transactional
    public void softDelete(Long id) {
        Runbook r = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("runbook", id));
        r.setDeletedAt(Instant.now());
        repo.save(r);
    }

    private void apply(Runbook r, RunbookRequest req) {
        r.setCode(req.code());
        r.setTitle(req.title());
        r.setBody(req.body());
        r.setTags(req.tags());
        r.setAppliesToResourceType(req.appliesToResourceType());
    }
}
