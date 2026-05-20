package vn.fpt.agentx.inventory.dashboardv2.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.audit.AuditLogRepository;
import vn.fpt.agentx.inventory.contract.repository.ContractRepository;
import vn.fpt.agentx.inventory.dashboardv2.entity.DashboardWidget;
import vn.fpt.agentx.inventory.rca.entity.Incident;
import vn.fpt.agentx.inventory.rca.repository.IncidentRepository;
import vn.fpt.agentx.inventory.repository.CiSoftwareLicenseRepository;
import vn.fpt.agentx.inventory.repository.CiSslCertificateRepository;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Resolve data cho 1 {@link DashboardWidget} dựa trên {@code widget_type} + {@code config}.
 *
 * Trả về object thuần JSON-serializable:
 * - KPI_CARD: {value, unit?, trend?}
 * - COUNT_BY_DIMENSION: {labels[], values[]}
 * - EXPIRING_LIST: [{type, code, name, daysLeft}]
 * - INCIDENT_LIST: [{id, code, title, severity, status, openedAt}]
 * - RECENT_ACTIVITY: [{at, user, action, entity}]
 * - TEXT_BLOCK: {markdown}
 */
@Service
@RequiredArgsConstructor
public class WidgetDataService {

    private final CiSslCertificateRepository sslRepo;
    private final CiSoftwareLicenseRepository licenseRepo;
    private final ContractRepository contractRepo;
    private final IncidentRepository incidentRepo;
    private final AuditLogRepository auditRepo;
    private final JdbcTemplate jdbc;

    @Transactional(readOnly = true)
    public Object resolve(DashboardWidget w) {
        return switch (w.getWidgetType()) {
            case KPI_CARD            -> resolveKpi(w.getConfig());
            case COUNT_BY_DIMENSION  -> resolveCountByDimension(w.getConfig());
            case EXPIRING_LIST       -> resolveExpiringList(w.getConfig());
            case INCIDENT_LIST       -> resolveIncidentList(w.getConfig());
            case RECENT_ACTIVITY     -> resolveRecentActivity(w.getConfig());
            case TEXT_BLOCK          -> Map.of("markdown", w.getConfig().getOrDefault("markdown", ""));
        };
    }

    private Object resolveKpi(Map<String, Object> cfg) {
        String metric = String.valueOf(cfg.getOrDefault("metric", ""));
        return switch (metric) {
            case "ci.total" -> Map.of("value", ciCount());
            case "incident.open" -> Map.of("value", incidentRepo.findAll().stream()
                    .filter(i -> i.getStatus() == Incident.Status.OPEN
                              || i.getStatus() == Incident.Status.INVESTIGATING).count());
            case "ssl.expiring_60" -> Map.of("value",
                    sslRepo.findByDeletedAtIsNullAndValidToLessThanEqualOrderByValidToAsc(
                            LocalDate.now().plusDays(60)).size());
            case "license.expiring_60" -> Map.of("value",
                    licenseRepo.findByDeletedAtIsNullAndExpiryDateLessThanEqualOrderByExpiryDateAsc(
                            LocalDate.now().plusDays(60)).size());
            case "contract.expiring_60" -> Map.of("value",
                    contractRepo.findActiveExpiringBefore(LocalDate.now().plusDays(60)).size());
            default -> Map.of("value", 0, "error", "unknown metric: " + metric);
        };
    }

    private long ciCount() {
        Long n = jdbc.queryForObject("SELECT COUNT(*) FROM ci WHERE deleted_at IS NULL", Long.class);
        return n == null ? 0 : n;
    }

    private Object resolveCountByDimension(Map<String, Object> cfg) {
        String dim = String.valueOf(cfg.getOrDefault("dimension", "status"));
        String sql = switch (dim) {
            case "status"             -> "SELECT status, COUNT(*) FROM ci WHERE deleted_at IS NULL GROUP BY status ORDER BY 2 DESC";
            case "environment"        -> "SELECT COALESCE(environment, 'UNSET'), COUNT(*) FROM ci WHERE deleted_at IS NULL GROUP BY environment ORDER BY 2 DESC";
            case "criticality"        -> "SELECT COALESCE(business_criticality, 'UNSET'), COUNT(*) FROM ci WHERE deleted_at IS NULL GROUP BY business_criticality ORDER BY 2 DESC";
            case "resource_type"      -> "SELECT resource_type, COUNT(*) FROM ci WHERE deleted_at IS NULL GROUP BY resource_type ORDER BY 2 DESC";
            case "incident_severity"  -> "SELECT severity, COUNT(*) FROM incident GROUP BY severity ORDER BY 2 DESC";
            case "incident_status"    -> "SELECT status, COUNT(*) FROM incident GROUP BY status ORDER BY 2 DESC";
            default -> null;
        };
        if (sql == null) return Map.of("labels", List.of(), "values", List.of(), "error", "unknown dimension: " + dim);
        List<Map<String, Object>> rows = jdbc.query(sql, (rs, n) -> Map.of(
                "label", rs.getString(1),
                "value", rs.getLong(2)
        ));
        List<String> labels = new ArrayList<>();
        List<Long> values = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            labels.add(String.valueOf(r.get("label")));
            values.add(((Number) r.get("value")).longValue());
        }
        return Map.of("labels", labels, "values", values);
    }

    private Object resolveExpiringList(Map<String, Object> cfg) {
        int days = ((Number) cfg.getOrDefault("days", 90)).intValue();
        LocalDate threshold = LocalDate.now().plusDays(days);

        @SuppressWarnings("unchecked")
        List<String> typesCfg = (List<String>) cfg.getOrDefault("types", List.of("ssl", "license", "contract"));

        List<Map<String, Object>> out = new ArrayList<>();
        if (typesCfg.contains("ssl")) {
            sslRepo.findByDeletedAtIsNullAndValidToLessThanEqualOrderByValidToAsc(threshold).forEach(c -> {
                if (c.getValidTo() == null) return;
                long daysLeft = ChronoUnit.DAYS.between(LocalDate.now(), c.getValidTo());
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("type", "SSL");
                m.put("id", c.getId());
                m.put("code", c.getCode());
                m.put("name", c.getCommonName());
                m.put("expiryDate", c.getValidTo().toString());
                m.put("daysLeft", daysLeft);
                out.add(m);
            });
        }
        if (typesCfg.contains("license")) {
            licenseRepo.findByDeletedAtIsNullAndExpiryDateLessThanEqualOrderByExpiryDateAsc(threshold).forEach(l -> {
                if (l.getExpiryDate() == null) return;
                long daysLeft = ChronoUnit.DAYS.between(LocalDate.now(), l.getExpiryDate());
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("type", "LICENSE");
                m.put("id", l.getId());
                m.put("code", l.getCode());
                m.put("name", l.getProduct());
                m.put("expiryDate", l.getExpiryDate().toString());
                m.put("daysLeft", daysLeft);
                out.add(m);
            });
        }
        if (typesCfg.contains("contract")) {
            contractRepo.findActiveExpiringBefore(threshold).forEach(c -> {
                long daysLeft = ChronoUnit.DAYS.between(LocalDate.now(), c.getEndDate());
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("type", "CONTRACT");
                m.put("id", c.getId());
                m.put("code", c.getCode());
                m.put("name", c.getTitle());
                m.put("expiryDate", c.getEndDate().toString());
                m.put("daysLeft", daysLeft);
                out.add(m);
            });
        }
        out.sort((a, b) -> Long.compare(((Number) a.get("daysLeft")).longValue(),
                                         ((Number) b.get("daysLeft")).longValue()));
        int limit = ((Number) cfg.getOrDefault("limit", 20)).intValue();
        return out.size() > limit ? out.subList(0, limit) : out;
    }

    private Object resolveIncidentList(Map<String, Object> cfg) {
        int limit = ((Number) cfg.getOrDefault("limit", 10)).intValue();
        return incidentRepo.findAll(PageRequest.of(0, limit,
                        org.springframework.data.domain.Sort.by("openedAt").descending()))
                .map(i -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", i.getId());
                    m.put("code", i.getCode());
                    m.put("title", i.getTitle());
                    m.put("severity", i.getSeverity().name());
                    m.put("status", i.getStatus().name());
                    m.put("openedAt", i.getOpenedAt().toString());
                    return m;
                })
                .getContent();
    }

    private Object resolveRecentActivity(Map<String, Object> cfg) {
        int limit = ((Number) cfg.getOrDefault("limit", 10)).intValue();
        return auditRepo.findTop10ByOrderByOccurredAtDesc().stream().limit(limit).map(a -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("at", a.getOccurredAt() == null ? null : a.getOccurredAt().toString());
            m.put("user", a.getUsername());
            m.put("action", a.getAction());
            m.put("entityType", a.getEntityType());
            m.put("entityId", a.getEntityId());
            return m;
        }).toList();
    }
}
