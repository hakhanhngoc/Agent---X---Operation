package vn.fpt.agentx.inventory.discovery.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryFinding;
import vn.fpt.agentx.inventory.entity.CiServer;
import vn.fpt.agentx.inventory.repository.CiServerRepository;

import java.util.List;
import java.util.Set;
import java.util.LinkedHashSet;

/**
 * Match finding với CI hiện có. Score-based — match đầu tiên (theo priority cao nhất):
 *
 * 1. Serial number exact (weight 100)
 * 2. MAC address exact (weight 90)
 * 3. Hostname exact (weight 80)
 * 4. FQDN exact (weight 80)
 * 5. IP exact (weight 70)
 *
 * Nếu cùng 1 finding match nhiều CI khác nhau → CONFLICTING; còn lại NEW hoặc MATCHED.
 *
 * Phase 5.5 sẽ thêm match cho Network Device qua mgmt_ip/serial.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ReconciliationService {

    private final CiServerRepository serverRepo;

    @Transactional
    public void reconcile(DiscoveryFinding f) {
        if (f.getFindingType() != DiscoveryFinding.FindingType.SERVER) {
            // Pilot chỉ reconcile SERVER. Network device/storage để phase 5.5.
            f.setMatchStatus(DiscoveryFinding.MatchStatus.NEW);
            return;
        }

        Set<Long> matched = new LinkedHashSet<>();
        StringBuilder reason = new StringBuilder();

        if (f.getSerialNumber() != null) {
            List<CiServer> by = serverRepo.findBySerialNumber(f.getSerialNumber());
            if (!by.isEmpty()) {
                by.forEach(c -> matched.add(c.getId()));
                reason.append("serial=").append(f.getSerialNumber()).append("; ");
            }
        }
        if (matched.isEmpty() && f.getMac() != null) {
            List<CiServer> by = serverRepo.findByMacAddress(f.getMac());
            if (!by.isEmpty()) {
                by.forEach(c -> matched.add(c.getId()));
                reason.append("mac=").append(f.getMac()).append("; ");
            }
        }
        if (matched.isEmpty() && f.getHostname() != null) {
            List<CiServer> by = serverRepo.findByHostnameOrFqdn(f.getHostname());
            if (!by.isEmpty()) {
                by.forEach(c -> matched.add(c.getId()));
                reason.append("hostname=").append(f.getHostname()).append("; ");
            }
        }
        if (matched.isEmpty() && f.getFqdn() != null) {
            List<CiServer> by = serverRepo.findByHostnameOrFqdn(f.getFqdn());
            if (!by.isEmpty()) {
                by.forEach(c -> matched.add(c.getId()));
                reason.append("fqdn=").append(f.getFqdn()).append("; ");
            }
        }
        if (matched.isEmpty() && f.getIp() != null) {
            List<CiServer> by = serverRepo.findByIp(f.getIp());
            if (!by.isEmpty()) {
                by.forEach(c -> matched.add(c.getId()));
                reason.append("ip=").append(f.getIp()).append("; ");
            }
        }

        if (matched.isEmpty()) {
            f.setMatchStatus(DiscoveryFinding.MatchStatus.NEW);
        } else if (matched.size() == 1) {
            f.setMatchStatus(DiscoveryFinding.MatchStatus.MATCHED);
            f.setMatchedCiId(matched.iterator().next());
            f.setMatchReason(reason.toString().trim());
        } else {
            f.setMatchStatus(DiscoveryFinding.MatchStatus.CONFLICTING);
            f.setMatchReason("Conflicting matches: CI ids " + matched + " — " + reason);
        }
    }
}
