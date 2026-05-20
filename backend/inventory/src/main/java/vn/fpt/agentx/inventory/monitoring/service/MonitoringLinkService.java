package vn.fpt.agentx.inventory.monitoring.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.entity.CiServer;
import vn.fpt.agentx.inventory.monitoring.dto.CiMonitoringLinkRequest;
import vn.fpt.agentx.inventory.monitoring.dto.CiMonitoringLinkResponse;
import vn.fpt.agentx.inventory.monitoring.entity.CiMonitoringLink;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;
import vn.fpt.agentx.inventory.monitoring.repository.CiMonitoringLinkRepository;
import vn.fpt.agentx.inventory.monitoring.repository.MonitoringSourceRepository;
import vn.fpt.agentx.inventory.monitoring.source.MonitoringSource;
import vn.fpt.agentx.inventory.monitoring.source.MonitoringSourceRegistry;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiServerRepository;

import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
public class MonitoringLinkService {

    private final CiMonitoringLinkRepository linkRepo;
    private final MonitoringSourceRepository sourceRepo;
    private final MonitoringSourceRegistry registry;
    private final CiRepository ciRepository;
    private final CiServerRepository serverRepo;

    @Transactional(readOnly = true)
    public List<CiMonitoringLinkResponse> listForCi(Long ciId) {
        List<CiMonitoringLink> links = linkRepo.findByCiIdAndEnabledTrue(ciId);
        if (links.isEmpty()) return List.of();
        Map<Long, MonitoringSourceEntity> sourceMap = new HashMap<>();
        sourceRepo.findAllById(links.stream().map(CiMonitoringLink::getSourceId).toList())
                .forEach(s -> sourceMap.put(s.getId(), s));
        return links.stream().map(l -> {
            MonitoringSourceEntity src = sourceMap.get(l.getSourceId());
            return CiMonitoringLinkResponse.from(l,
                    src == null ? "?" : src.getCode(),
                    src == null ? "?" : src.getName());
        }).toList();
    }

    @Transactional
    public CiMonitoringLinkResponse link(CiMonitoringLinkRequest req) {
        ciRepository.findByIdAndDeletedAtIsNull(req.ciId())
                .orElseThrow(() -> ResourceNotFoundException.byId("ci", req.ciId()));
        MonitoringSourceEntity src = sourceRepo.findByIdAndDeletedAtIsNull(req.sourceId())
                .orElseThrow(() -> ResourceNotFoundException.byId("monitoring_source", req.sourceId()));
        linkRepo.findByCiIdAndSourceIdAndExternalRef(req.ciId(), req.sourceId(), req.externalRef())
                .ifPresent(existing -> { throw new DuplicateResourceException("monitoring.error.link_duplicate"); });

        CiMonitoringLink l = new CiMonitoringLink();
        l.setCiId(req.ciId());
        l.setSourceId(req.sourceId());
        l.setExternalRef(req.externalRef());
        l.setAutoMatched(false);
        l.setEnabled(true);
        l.setCreatedAt(Instant.now());
        l.setCreatedBy(SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null));
        return CiMonitoringLinkResponse.from(linkRepo.save(l), src.getCode(), src.getName());
    }

    @Transactional
    public void unlink(Long linkId) {
        CiMonitoringLink l = linkRepo.findById(linkId)
                .orElseThrow(() -> ResourceNotFoundException.byId("monitoring_link", linkId));
        linkRepo.delete(l);
    }

    /**
     * Auto-discover từ source X → matching với CI hiện có theo hostname/IP.
     * Trả về số link đã tạo.
     *
     * Pilot: chỉ match với CiServer (hostname / fqdn / ipPrivate / ipPublic). Có thể mở rộng
     * cho CiNetworkDevice / CiStorage sau.
     */
    @Transactional
    public AutoMatchResult autoMatch(Long sourceId) {
        MonitoringSourceEntity src = sourceRepo.findByIdAndDeletedAtIsNull(sourceId)
                .orElseThrow(() -> ResourceNotFoundException.byId("monitoring_source", sourceId));
        MonitoringSource impl = registry.forType(src.getType());

        List<MonitoringSource.DiscoveredTarget> targets;
        try {
            targets = impl.discoverTargets(src);
        } catch (Exception ex) {
            throw new BusinessException("monitoring.error.discovery_failed", ex.getMessage());
        }

        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        List<CiServer> servers = serverRepo.findAll().stream()
                .filter(s -> s.getDeletedAt() == null).toList();

        int created = 0, skipped = 0, ambiguous = 0;
        List<String> unmatched = new ArrayList<>();
        for (MonitoringSource.DiscoveredTarget t : targets) {
            List<CiServer> matched = match(servers, t);
            if (matched.isEmpty()) {
                unmatched.add(t.displayName());
                continue;
            }
            if (matched.size() > 1) { ambiguous++; continue; }
            Ci ci = matched.get(0);
            if (linkRepo.findByCiIdAndSourceIdAndExternalRef(ci.getId(), src.getId(), t.externalRef()).isPresent()) {
                skipped++;
                continue;
            }
            CiMonitoringLink l = new CiMonitoringLink();
            l.setCiId(ci.getId());
            l.setSourceId(src.getId());
            l.setExternalRef(t.externalRef());
            l.setAutoMatched(true);
            l.setEnabled(true);
            l.setCreatedAt(Instant.now());
            l.setCreatedBy(actor);
            linkRepo.save(l);
            created++;
        }
        return new AutoMatchResult(targets.size(), created, skipped, ambiguous, unmatched);
    }

    private List<CiServer> match(List<CiServer> all, MonitoringSource.DiscoveredTarget t) {
        List<CiServer> matched = new ArrayList<>();
        for (CiServer s : all) {
            if (t.hostname() != null && !t.hostname().isBlank()) {
                if (eqIgnoreCase(s.getHostname(), t.hostname()) || eqIgnoreCase(s.getFqdn(), t.hostname())) {
                    matched.add(s);
                    continue;
                }
            }
            if (t.ipAddress() != null && !t.ipAddress().isBlank()) {
                if (Objects.equals(s.getIpPrivate(), t.ipAddress()) || Objects.equals(s.getIpPublic(), t.ipAddress())) {
                    matched.add(s);
                }
            }
        }
        return matched;
    }

    private static boolean eqIgnoreCase(String a, String b) {
        return a != null && a.equalsIgnoreCase(b);
    }

    public record AutoMatchResult(int totalTargets, int created, int skipped, int ambiguous, List<String> unmatched) {}
}
