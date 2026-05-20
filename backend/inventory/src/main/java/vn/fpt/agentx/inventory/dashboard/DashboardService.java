package vn.fpt.agentx.inventory.dashboard;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.audit.AuditLogRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DashboardService {

    private final CiRepository ciRepo;
    private final AuditLogRepository auditRepo;

    @Transactional(readOnly = true)
    public DashboardStatsResponse stats() {
        Map<String, Long> totals = toCountMap(ciRepo.countByResourceType());
        long all = totals.values().stream().mapToLong(Long::longValue).sum();
        totals.put("all", all);

        Map<String, Long> byStatus = toCountMap(ciRepo.countByStatus());
        Map<String, Long> byEnv = toCountMap(ciRepo.countByEnvironment());
        Map<String, Long> byCriticality = toCountMap(ciRepo.countByCriticality());

        List<DashboardStatsResponse.ActivityEntry> recent = auditRepo.findTop10ByOrderByOccurredAtDesc()
                .stream()
                .map(a -> new DashboardStatsResponse.ActivityEntry(
                        a.getOccurredAt(),
                        a.getUsername(),
                        a.getAction(),
                        a.getEntityType(),
                        a.getEntityId()))
                .toList();

        return new DashboardStatsResponse(totals, byStatus, byEnv, byCriticality, recent);
    }

    private static Map<String, Long> toCountMap(List<Object[]> rows) {
        Map<String, Long> out = new LinkedHashMap<>();
        for (Object[] row : rows) {
            String key = row[0] == null ? "UNSET" : row[0].toString();
            long count = ((Number) row[1]).longValue();
            out.put(key, count);
        }
        return out;
    }
}
