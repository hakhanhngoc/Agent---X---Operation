package vn.fpt.agentx.inventory.rca.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.entity.Tag;
import vn.fpt.agentx.inventory.rca.entity.Incident;
import vn.fpt.agentx.inventory.rca.entity.IncidentSuspect;
import vn.fpt.agentx.inventory.rca.entity.RcaRule;
import vn.fpt.agentx.inventory.rca.repository.IncidentSuspectRepository;
import vn.fpt.agentx.inventory.rca.repository.RcaRuleRepository;
import vn.fpt.agentx.inventory.repository.CiRelationshipRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Rule engine — evaluate {@link RcaRule} với context {@link Incident} + nguồn CI để
 * sinh {@link IncidentSuspect}.
 *
 * Cách hoạt động:
 * 1. Lấy tất cả rule enabled, sort theo priority ASC
 * 2. Match WHEN predicate (event_type, severity, resource_type, tag) — NULL = wildcard
 * 3. Resolve target suspects theo strategy:
 *    - SELF: chính CI nguồn
 *    - UPSTREAM: ancestors qua ci_relationship (recursive CTE, max depth = then_max_depth)
 *    - DOWNSTREAM: descendants
 *    - TAG_MATCH: CI cùng tag với CI nguồn (trừ chính nó)
 *    - SAME_DC: pilot chưa implement (không có column datacenter chung)
 * 4. Score = rule_weight / (1 + depth) — relations xa hơn được score thấp hơn
 * 5. Upsert suspect (uk_suspect: incident × ci × rule_code) — không trùng
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class RuleEngineService {

    private final RcaRuleRepository ruleRepo;
    private final IncidentSuspectRepository suspectRepo;
    private final CiRepository ciRepo;
    private final CiRelationshipRepository relRepo;

    @Transactional
    public int evaluate(Incident incident, String triggerEventType) {
        if (incident.getCiId() == null) return 0;
        Ci source = ciRepo.findByIdAndDeletedAtIsNull(incident.getCiId()).orElse(null);
        if (source == null) {
            log.warn("Incident {} has missing source CI {}", incident.getId(), incident.getCiId());
            return 0;
        }
        List<RcaRule> rules = ruleRepo.findByEnabledTrueOrderByPriorityAsc();
        int added = 0;
        for (RcaRule rule : rules) {
            if (!matches(rule, source, incident, triggerEventType)) continue;
            added += applyRule(rule, source, incident);
        }
        log.info("RuleEngine evaluated {} rules, added {} suspects for incident {}",
                rules.size(), added, incident.getCode());
        return added;
    }

    private boolean matches(RcaRule rule, Ci source, Incident inc, String triggerEvent) {
        if (rule.getWhenEventType() != null && !"*".equals(rule.getWhenEventType())
                && !rule.getWhenEventType().equalsIgnoreCase(triggerEvent)) return false;
        if (rule.getWhenSeverity() != null
                && !rule.getWhenSeverity().equalsIgnoreCase(inc.getSeverity().name())) return false;
        if (rule.getWhenResourceType() != null
                && !rule.getWhenResourceType().equalsIgnoreCase(source.getResourceType())) return false;
        if (rule.getWhenTag() != null && !hasTag(source, rule.getWhenTag())) return false;
        return true;
    }

    private boolean hasTag(Ci ci, String tagName) {
        if (ci.getTags() == null) return false;
        for (Tag t : ci.getTags()) {
            if (tagName.equalsIgnoreCase(t.getName())) return true;
        }
        return false;
    }

    private int applyRule(RcaRule rule, Ci source, Incident incident) {
        int count = 0;
        List<long[]> targets = resolveTargets(rule, source);  // [ciId, depth]
        for (long[] t : targets) {
            long ciId = t[0];
            int depth = (int) t[1];
            int score = scoreFor(rule.getThenWeight(), depth);
            if (saveSuspect(incident.getId(), ciId, score, depth, rule)) count++;
        }
        return count;
    }

    private List<long[]> resolveTargets(RcaRule rule, Ci source) {
        List<long[]> out = new ArrayList<>();
        switch (rule.getThenSuspectStrategy()) {
            case SELF -> out.add(new long[]{source.getId(), 0});
            case UPSTREAM -> {
                List<Object[]> rows = relRepo.findUpstream(source.getId(), rule.getThenMaxDepth());
                for (Object[] r : rows) {
                    out.add(new long[]{((Number) r[0]).longValue(), ((Number) r[1]).intValue()});
                }
            }
            case DOWNSTREAM -> {
                List<Object[]> rows = relRepo.findDownstream(source.getId(), rule.getThenMaxDepth());
                for (Object[] r : rows) {
                    out.add(new long[]{((Number) r[0]).longValue(), ((Number) r[1]).intValue()});
                }
            }
            case TAG_MATCH -> {
                if (source.getTags() == null || source.getTags().isEmpty()) break;
                Set<String> tagNamesLower = new HashSet<>();
                for (Tag t : source.getTags()) tagNamesLower.add(t.getName().toLowerCase());
                // Lookup theo index (ci_tag join tag) thay vì full scan ci.findAll()
                List<Long> ids = ciRepo.findIdsByAnyTagExcept(tagNamesLower, source.getId());
                for (Long ciId : ids) {
                    out.add(new long[]{ciId, 1});
                }
            }
            case SAME_DC -> {
                // Pilot: không có cột datacenter ở Ci base — skip
            }
        }
        return out;
    }

    private int scoreFor(int weight, int depth) {
        return Math.max(1, weight - depth * 10);
    }

    private boolean saveSuspect(Long incidentId, long ciId, int score, int depth, RcaRule rule) {
        try {
            IncidentSuspect s = new IncidentSuspect();
            s.setIncidentId(incidentId);
            s.setCiId(ciId);
            s.setScore(score);
            s.setDepth(depth);
            s.setRuleCode(rule.getCode());
            s.setRunbookId(rule.getThenRunbookId());
            s.setReason(rule.getName());
            s.setCreatedAt(Instant.now());
            suspectRepo.save(s);
            return true;
        } catch (Exception e) {
            // Unique violation — đã có suspect cho (incident, ci, rule_code)
            log.debug("Skip duplicate suspect incident={} ci={} rule={}: {}",
                    incidentId, ciId, rule.getCode(), e.getMessage());
            return false;
        }
    }
}
