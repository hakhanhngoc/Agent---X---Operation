package vn.fpt.agentx.inventory.rca.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;
import vn.fpt.agentx.inventory.rca.entity.Incident;

import java.util.Map;

/**
 * Khi monitoring (Phase 4) phát hiện CI down → tự mở incident + run rule engine.
 *
 * De-dup theo (source=MONITORING, source_ref = ciId). Khi CI khôi phục, listener khác có thể
 * tự đóng incident — tạm thời để operator tự đóng thủ công.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class IncidentAutoOpenListener {

    private final IncidentService incidentService;

    /**
     * In-memory ApplicationEvent — chạy ngay (không cần đợi commit) vì RuleEngine cần data đã commit.
     * Dùng @Async để không block thread phát hành event.
     */
    @Async
    @EventListener
    public void onDomainEvent(DomainEvent evt) {
        if (!DomainEventTypes.CI_HEALTH_DOWN.equals(evt.eventType())) return;

        Map<String, Object> p = evt.payload();
        Long ciId = toLong(p.get("ciId"));
        if (ciId == null) {
            log.warn("CI_HEALTH_DOWN event missing ciId, skip incident open");
            return;
        }
        String ciCode = String.valueOf(p.getOrDefault("ciCode", ""));
        String ciName = String.valueOf(p.getOrDefault("ciName", "(unknown)"));
        String message = String.valueOf(p.getOrDefault("message", ""));

        String sourceRef = "ci-" + ciId;
        try {
            incidentService.openFromEvent(
                    Incident.Source.MONITORING,
                    sourceRef,
                    "CI down: " + ciCode + " - " + ciName,
                    message.isBlank() ? null : message,
                    Incident.Severity.ERROR,
                    ciId,
                    DomainEventTypes.CI_HEALTH_DOWN);
        } catch (Exception ex) {
            log.error("Failed to auto-open incident for CI {} - {}: {}", ciId, ciCode, ex.getMessage(), ex);
        }
    }

    private Long toLong(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.longValue();
        try { return Long.parseLong(o.toString()); } catch (NumberFormatException e) { return null; }
    }
}
