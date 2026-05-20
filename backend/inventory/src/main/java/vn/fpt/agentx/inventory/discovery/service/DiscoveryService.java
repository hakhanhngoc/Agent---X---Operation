package vn.fpt.agentx.inventory.discovery.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryFinding;
import vn.fpt.agentx.inventory.discovery.entity.DiscoverySession;
import vn.fpt.agentx.inventory.discovery.probe.Probe;
import vn.fpt.agentx.inventory.discovery.repository.DiscoveryFindingRepository;
import vn.fpt.agentx.inventory.discovery.repository.DiscoverySessionRepository;

import java.time.Instant;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Slf4j
public class DiscoveryService {

    private final DiscoverySessionRepository sessionRepo;
    private final DiscoveryFindingRepository findingRepo;
    private final ReconciliationService reconciliation;
    private final Map<DiscoverySession.ProbeType, Probe> probes;

    public DiscoveryService(DiscoverySessionRepository sessionRepo,
                             DiscoveryFindingRepository findingRepo,
                             ReconciliationService reconciliation,
                             List<Probe> probeList) {
        this.sessionRepo = sessionRepo;
        this.findingRepo = findingRepo;
        this.reconciliation = reconciliation;
        EnumMap<DiscoverySession.ProbeType, Probe> map = new EnumMap<>(DiscoverySession.ProbeType.class);
        for (Probe p : probeList) map.put(p.type(), p);
        // MANUAL_BATCH dùng cùng probe với FILE_IMPORT
        map.putIfAbsent(DiscoverySession.ProbeType.MANUAL_BATCH, map.get(DiscoverySession.ProbeType.FILE_IMPORT));
        this.probes = map;
        log.info("DiscoveryService registered probe types: {}", map.keySet());
    }

    @Transactional
    public DiscoverySession createAndRun(String name, DiscoverySession.ProbeType probeType,
                                          String targetScope, Long credentialId, Object input) {
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        DiscoverySession s = new DiscoverySession();
        s.setName(name);
        s.setProbeType(probeType);
        s.setTargetScope(targetScope);
        s.setCredentialId(credentialId);
        s.setStatus(DiscoverySession.Status.RUNNING);
        s.setStartedAt(Instant.now());
        s.setTriggeredBy(actor);
        s = sessionRepo.save(s);

        Probe probe = probes.get(probeType);
        if (probe == null) {
            s.setStatus(DiscoverySession.Status.FAILED);
            s.setErrorMessage("No probe registered for type " + probeType);
            s.setCompletedAt(Instant.now());
            return sessionRepo.save(s);
        }

        try {
            List<DiscoveryFinding> findings = probe.run(s, input);
            int n = 0, matched = 0, conflicting = 0;
            for (DiscoveryFinding f : findings) {
                reconciliation.reconcile(f);
                findingRepo.save(f);
                n++;
                if (f.getMatchStatus() == DiscoveryFinding.MatchStatus.MATCHED) matched++;
                if (f.getMatchStatus() == DiscoveryFinding.MatchStatus.CONFLICTING) conflicting++;
            }
            Map<String, Object> summary = new HashMap<>();
            summary.put("total", n);
            summary.put("matched", matched);
            summary.put("conflicting", conflicting);
            summary.put("new", n - matched - conflicting);
            s.setSummary(summary);
            s.setStatus(DiscoverySession.Status.COMPLETED);
            s.setCompletedAt(Instant.now());
            return sessionRepo.save(s);
        } catch (Exception ex) {
            log.error("Probe {} failed: {}", probeType, ex.getMessage(), ex);
            s.setStatus(DiscoverySession.Status.FAILED);
            s.setErrorMessage(ex.getMessage());
            s.setCompletedAt(Instant.now());
            return sessionRepo.save(s);
        }
    }

    @Transactional(readOnly = true)
    public DiscoverySession get(Long id) {
        return sessionRepo.findById(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("discovery_session", id));
    }

    @Transactional(readOnly = true)
    public List<DiscoveryFinding> findings(Long sessionId) {
        return findingRepo.findBySessionIdOrderByIdAsc(sessionId);
    }

    @Transactional
    public void ignoreFinding(Long findingId) {
        DiscoveryFinding f = findingRepo.findById(findingId)
                .orElseThrow(() -> ResourceNotFoundException.byId("finding", findingId));
        if (Boolean.TRUE.equals(f.getApplied())) {
            throw new BusinessException("discovery.error.already_applied");
        }
        f.setMatchStatus(DiscoveryFinding.MatchStatus.IGNORED);
        findingRepo.save(f);
    }
}
