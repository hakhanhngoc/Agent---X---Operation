package vn.fpt.agentx.inventory.discovery.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryFinding;
import vn.fpt.agentx.inventory.discovery.repository.DiscoveryFindingRepository;
import vn.fpt.agentx.inventory.entity.CiServer;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiServerRepository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Apply 1 hoặc nhiều {@link DiscoveryFinding} vào CMDB:
 * - NEW  → tạo CI mới (CiServer cho FindingType.SERVER)
 * - MATCHED → update CI hiện có (overlay non-null fields)
 * - CONFLICTING / IGNORED → SKIPPED
 *
 * Apply là idempotent: nếu finding đã applied → SKIPPED không re-run.
 *
 * Pilot chỉ apply FindingType.SERVER. Network device + storage để phase 5.5.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ApplyService {

    private final DiscoveryFindingRepository findingRepo;
    private final CiServerRepository serverRepo;
    private final CiRepository ciRepo;

    @Transactional
    public DiscoveryFinding.ApplyAction applyOne(Long findingId) {
        DiscoveryFinding f = findingRepo.findById(findingId)
                .orElseThrow(() -> ResourceNotFoundException.byId("finding", findingId));
        if (Boolean.TRUE.equals(f.getApplied())) {
            return f.getApplyAction() == null ? DiscoveryFinding.ApplyAction.SKIPPED : f.getApplyAction();
        }
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);

        DiscoveryFinding.ApplyAction action = switch (f.getMatchStatus()) {
            case NEW -> createCi(f);
            case MATCHED -> updateCi(f);
            case CONFLICTING, IGNORED -> DiscoveryFinding.ApplyAction.SKIPPED;
        };

        f.setApplied(true);
        f.setAppliedAt(Instant.now());
        f.setAppliedBy(actor);
        f.setApplyAction(action);
        findingRepo.save(f);
        return action;
    }

    @Transactional
    public Map<String, Integer> applyMany(List<Long> findingIds) {
        int created = 0, updated = 0, skipped = 0;
        for (Long id : findingIds) {
            DiscoveryFinding.ApplyAction a = applyOne(id);
            switch (a) {
                case CREATED -> created++;
                case UPDATED -> updated++;
                case SKIPPED -> skipped++;
            }
        }
        return Map.of("created", created, "updated", updated, "skipped", skipped);
    }

    private DiscoveryFinding.ApplyAction createCi(DiscoveryFinding f) {
        if (f.getFindingType() != DiscoveryFinding.FindingType.SERVER) {
            return DiscoveryFinding.ApplyAction.SKIPPED;
        }
        String code = generateCode(f);
        if (ciRepo.existsByCodeAndDeletedAtIsNull(code)) {
            throw new BusinessException("discovery.error.code_collision", code);
        }
        CiServer s = new CiServer();
        s.setCode(code);
        s.setName(f.getHostname() != null ? f.getHostname()
                : (f.getFqdn() != null ? f.getFqdn() : "Discovered-" + f.getId()));
        s.setStatus(CiStatus.IN_USE);
        applyServerFields(s, f);
        serverRepo.save(s);
        f.setMatchedCiId(s.getId());
        return DiscoveryFinding.ApplyAction.CREATED;
    }

    private DiscoveryFinding.ApplyAction updateCi(DiscoveryFinding f) {
        if (f.getMatchedCiId() == null) return DiscoveryFinding.ApplyAction.SKIPPED;
        CiServer s = serverRepo.findByIdAndDeletedAtIsNull(f.getMatchedCiId()).orElse(null);
        if (s == null) {
            // Match outdated — fallback to create
            return createCi(f);
        }
        applyServerFields(s, f);
        serverRepo.save(s);
        return DiscoveryFinding.ApplyAction.UPDATED;
    }

    private void applyServerFields(CiServer s, DiscoveryFinding f) {
        if (f.getHostname() != null && (s.getHostname() == null || s.getHostname().isBlank())) {
            s.setHostname(f.getHostname());
        }
        if (f.getFqdn() != null) s.setFqdn(f.getFqdn());
        if (f.getIp() != null && s.getIpPrivate() == null) s.setIpPrivate(f.getIp());
        if (f.getMac() != null) s.setMacAddress(f.getMac());
        if (f.getSerialNumber() != null) s.setSerialNumber(f.getSerialNumber());
        if (f.getVendor() != null) s.setVendor(f.getVendor());
        if (f.getVendor() != null && s.getManufacturer() == null) s.setManufacturer(f.getVendor());
        if (f.getModel() != null) s.setModel(f.getModel());

        // Overlay extra_attributes từ fingerprint (không ghi đè existing keys)
        if (f.getFingerprint() != null) {
            var attrs = s.getExtraAttributes();
            for (var e : f.getFingerprint().entrySet()) {
                attrs.putIfAbsent(e.getKey(), e.getValue());
            }
            attrs.put("discovery.last_finding_id", f.getId());
            attrs.put("discovery.last_applied_at", Instant.now().toString());
        }

        // Pilot — không set go-live tự động
        if (s.getGoLiveDate() == null) s.setGoLiveDate(LocalDate.now());
    }

    private String generateCode(DiscoveryFinding f) {
        String basis = (f.getHostname() != null ? f.getHostname()
                : f.getSerialNumber() != null ? f.getSerialNumber()
                : f.getIp() != null ? f.getIp() : "DISC-" + f.getId())
                .toUpperCase().replaceAll("[^A-Z0-9]", "-");
        if (basis.length() > 50) basis = basis.substring(0, 50);
        String candidate = "DSCV-" + basis;
        if (!ciRepo.existsByCodeAndDeletedAtIsNull(candidate)) return candidate;
        // Conflict — append finding id
        return "DSCV-" + basis + "-" + f.getId();
    }
}
