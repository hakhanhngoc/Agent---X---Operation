package vn.fpt.agentx.inventory.rca.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.rca.dto.RcaRuleRequest;
import vn.fpt.agentx.inventory.rca.dto.RcaRuleResponse;
import vn.fpt.agentx.inventory.rca.entity.RcaRule;
import vn.fpt.agentx.inventory.rca.repository.RcaRuleRepository;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class RcaRuleService {

    private final RcaRuleRepository repo;

    @Transactional(readOnly = true)
    public List<RcaRuleResponse> list() {
        return repo.findAllByOrderByPriorityAsc().stream().map(RcaRuleResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public RcaRuleResponse getById(Long id) {
        return repo.findById(id).map(RcaRuleResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("rca_rule", id));
    }

    @Transactional
    public RcaRuleResponse create(RcaRuleRequest req) {
        if (repo.existsByCode(req.code())) {
            throw new DuplicateResourceException("rca_rule.error.code_duplicate");
        }
        RcaRule r = new RcaRule();
        apply(r, req);
        r.setCreatedAt(Instant.now());
        return RcaRuleResponse.from(repo.save(r));
    }

    @Transactional
    public RcaRuleResponse update(Long id, RcaRuleRequest req) {
        RcaRule r = repo.findById(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("rca_rule", id));
        if (!r.getCode().equals(req.code()) && repo.existsByCode(req.code())) {
            throw new DuplicateResourceException("rca_rule.error.code_duplicate");
        }
        apply(r, req);
        return RcaRuleResponse.from(repo.save(r));
    }

    @Transactional
    public void delete(Long id) {
        if (!repo.existsById(id)) throw ResourceNotFoundException.byId("rca_rule", id);
        repo.deleteById(id);
    }

    private void apply(RcaRule r, RcaRuleRequest req) {
        r.setCode(req.code());
        r.setName(req.name());
        r.setDescription(req.description());
        if (req.enabled() != null) r.setEnabled(req.enabled());
        if (req.priority() != null) r.setPriority(req.priority());
        r.setWhenEventType(req.whenEventType());
        r.setWhenSeverity(req.whenSeverity());
        r.setWhenResourceType(req.whenResourceType());
        r.setWhenTag(req.whenTag());
        r.setThenSuspectStrategy(req.thenSuspectStrategy());
        if (req.thenWeight() != null) r.setThenWeight(req.thenWeight());
        if (req.thenMaxDepth() != null) r.setThenMaxDepth(req.thenMaxDepth());
        r.setThenRunbookId(req.thenRunbookId());
    }
}
