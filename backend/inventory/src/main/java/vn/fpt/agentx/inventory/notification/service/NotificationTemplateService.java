package vn.fpt.agentx.inventory.notification.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;

import java.util.Map;

/**
 * Render subject + body cho 1 event theo channel + locale.
 *
 * Pilot: template hard-coded inline để khỏi cần Mustache. Phase 7 trở đi sẽ swap
 * sang DB-driven template ({@code notification_template}) + Mustache.
 *
 * Format placeholder: {{key}} — replace bằng {@code payload.get(key)}.
 */
@Service
@RequiredArgsConstructor
public class NotificationTemplateService {

    public record Rendered(String subject, String body) {}

    public Rendered render(NotificationEvent event, NotificationDelivery.Channel channel, String locale) {
        String lang = (locale == null || locale.isBlank()) ? "vi" : locale;
        Map<String, Object> p = event.getPayload();
        return switch (event.getEventType()) {
            case DomainEventTypes.CI_STATUS_CHANGED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("CI {{ciCode}} đổi trạng thái: {{fromStatus}} → {{toStatus}}", p),
                            interpolate("""
                                    CI: {{ciCode}} - {{ciName}}
                                    Trạng thái cũ: {{fromStatus}}
                                    Trạng thái mới: {{toStatus}}
                                    Lý do: {{reason}}
                                    """, p))
                    : new Rendered(
                            interpolate("CI {{ciCode}} status: {{fromStatus}} → {{toStatus}}", p),
                            interpolate("""
                                    CI: {{ciCode}} - {{ciName}}
                                    From: {{fromStatus}}
                                    To: {{toStatus}}
                                    Reason: {{reason}}
                                    """, p));

            case DomainEventTypes.SSL_EXPIRING -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("SSL {{commonName}} sắp hết hạn trong {{daysLeft}} ngày", p),
                            interpolate("""
                                    Chứng chỉ SSL: {{commonName}}
                                    Hết hạn: {{validTo}}
                                    Số ngày còn lại: {{daysLeft}}
                                    Issuer: {{issuer}}
                                    """, p))
                    : new Rendered(
                            interpolate("SSL {{commonName}} expiring in {{daysLeft}} days", p),
                            interpolate("""
                                    Certificate: {{commonName}}
                                    Expires: {{validTo}}
                                    Days remaining: {{daysLeft}}
                                    Issuer: {{issuer}}
                                    """, p));

            case DomainEventTypes.LICENSE_EXPIRING -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("License {{product}} sắp hết hạn ({{daysLeft}} ngày)", p),
                            interpolate("""
                                    Sản phẩm: {{product}}
                                    Publisher: {{publisher}}
                                    Hết hạn: {{expiryDate}}
                                    Số ngày còn: {{daysLeft}}
                                    """, p))
                    : new Rendered(
                            interpolate("License {{product}} expiring ({{daysLeft}} days)", p),
                            interpolate("""
                                    Product: {{product}}
                                    Publisher: {{publisher}}
                                    Expires: {{expiryDate}}
                                    Days remaining: {{daysLeft}}
                                    """, p));

            case DomainEventTypes.CONTRACT_EXPIRING -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("Hợp đồng {{code}} sắp hết hạn ({{daysLeft}} ngày)", p),
                            interpolate("""
                                    Hợp đồng: {{code}} - {{title}}
                                    Vendor: {{vendor}}
                                    Hết hạn: {{endDate}}
                                    Số ngày còn: {{daysLeft}}
                                    """, p))
                    : new Rendered(
                            interpolate("Contract {{code}} expiring ({{daysLeft}} days)", p),
                            interpolate("""
                                    Contract: {{code}} - {{title}}
                                    Vendor: {{vendor}}
                                    End date: {{endDate}}
                                    Days remaining: {{daysLeft}}
                                    """, p));

            case DomainEventTypes.CI_HEALTH_DOWN -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("CI {{ciCode}} bị DOWN", p),
                            interpolate("CI: {{ciCode}} - {{ciName}}\nThông báo: {{message}}", p))
                    : new Rendered(
                            interpolate("CI {{ciCode}} is DOWN", p),
                            interpolate("CI: {{ciCode}} - {{ciName}}\nMessage: {{message}}", p));

            case DomainEventTypes.CI_HEALTH_RECOVERED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("CI {{ciCode}} đã khôi phục", p),
                            interpolate("CI: {{ciCode}} - {{ciName}} đã trở lại UP", p))
                    : new Rendered(
                            interpolate("CI {{ciCode}} recovered", p),
                            interpolate("CI: {{ciCode}} - {{ciName}} is back UP", p));

            case DomainEventTypes.MONITORING_SOURCE_FAILED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("Monitoring source {{sourceCode}} lỗi", p),
                            interpolate("Source: {{sourceCode}} - {{sourceName}}\nLỗi: {{error}}", p))
                    : new Rendered(
                            interpolate("Monitoring source {{sourceCode}} failed", p),
                            interpolate("Source: {{sourceCode}} - {{sourceName}}\nError: {{error}}", p));

            case DomainEventTypes.TICKET_CREATED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("Ticket {{ticketId}} đã tạo", p),
                            interpolate("CI: {{ciCode}} - {{ciName}}\nTicket: {{ticketId}}\nTiêu đề: {{title}}\nLink: {{ticketUrl}}", p))
                    : new Rendered(
                            interpolate("Ticket {{ticketId}} created", p),
                            interpolate("CI: {{ciCode}} - {{ciName}}\nTicket: {{ticketId}}\nTitle: {{title}}\nLink: {{ticketUrl}}", p));

            case DomainEventTypes.TICKET_STATUS_CHANGED, DomainEventTypes.TICKET_RESOLVED, DomainEventTypes.TICKET_CLOSED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("Ticket {{ticketId}}: {{status}}", p),
                            interpolate("CI: {{ciCode}}\nTicket: {{ticketId}}\nTrạng thái: {{status}}\nLink: {{ticketUrl}}", p))
                    : new Rendered(
                            interpolate("Ticket {{ticketId}}: {{status}}", p),
                            interpolate("CI: {{ciCode}}\nTicket: {{ticketId}}\nStatus: {{status}}\nLink: {{ticketUrl}}", p));

            case DomainEventTypes.IMPORT_JOB_FAILED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("Import job #{{jobId}} thất bại", p),
                            interpolate("Loại: {{resourceType}}\nFile: {{filename}}\nLý do: {{errorSummary}}", p))
                    : new Rendered(
                            interpolate("Import job #{{jobId}} failed", p),
                            interpolate("Type: {{resourceType}}\nFile: {{filename}}\nReason: {{errorSummary}}", p));

            // ----- V14 Service Inventory -----
            case DomainEventTypes.SERVICE_CREATED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("Service {{code}} đã được tạo", p),
                            interpolate("Code: {{code}}\nTên: {{name}}\nLoại: {{type}}", p))
                    : new Rendered(
                            interpolate("Service {{code}} created", p),
                            interpolate("Code: {{code}}\nName: {{name}}\nType: {{type}}", p));

            case DomainEventTypes.SERVICE_STATE_CHANGED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("Service {{code}}: {{from}} → {{to}}", p),
                            interpolate("Service: {{code}} - {{name}}\nState cũ: {{from}}\nState mới: {{to}}\nForce: {{forced}}", p))
                    : new Rendered(
                            interpolate("Service {{code}} state: {{from}} → {{to}}", p),
                            interpolate("Service: {{code}} - {{name}}\nFrom: {{from}}\nTo: {{to}}\nForced: {{forced}}", p));

            case DomainEventTypes.SERVICE_DEGRADED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("⚠ Service {{code}} suy giảm chất lượng", p),
                            interpolate("Service: {{code}} - {{name}}\nKhách hàng: {{customer}}\nTrạng thái: {{from}} → {{to}}", p))
                    : new Rendered(
                            interpolate("⚠ Service {{code}} degraded", p),
                            interpolate("Service: {{code}} - {{name}}\nCustomer: {{customer}}\nHealth: {{from}} → {{to}}", p));

            case DomainEventTypes.SERVICE_OUTAGE -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("🔴 Service {{code}} OUTAGE", p),
                            interpolate("Service: {{code}} - {{name}}\nKhách hàng: {{customer}}\nTrạng thái: {{from}} → {{to}}\nƯu tiên xử lý.", p))
                    : new Rendered(
                            interpolate("🔴 Service {{code}} OUTAGE", p),
                            interpolate("Service: {{code}} - {{name}}\nCustomer: {{customer}}\nHealth: {{from}} → {{to}}\nUrgent action required.", p));

            case DomainEventTypes.SERVICE_RECOVERED -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("✓ Service {{code}} đã phục hồi", p),
                            interpolate("Service: {{code}} - {{name}}\nKhách hàng: {{customer}}\nTrạng thái: {{from}} → {{to}}", p))
                    : new Rendered(
                            interpolate("✓ Service {{code}} recovered", p),
                            interpolate("Service: {{code}} - {{name}}\nCustomer: {{customer}}\nHealth: {{from}} → {{to}}", p));

            case DomainEventTypes.SERVICE_SLA_BREACH -> "vi".equals(lang)
                    ? new Rendered(
                            interpolate("⚠ Service {{code}} vi phạm SLA", p),
                            interpolate("Service: {{code}} - {{name}}\nKhách hàng: {{customer}}\nSLA target: {{target}}% | thực tế: {{actual}}%", p))
                    : new Rendered(
                            interpolate("⚠ Service {{code}} SLA breach", p),
                            interpolate("Service: {{code}} - {{name}}\nCustomer: {{customer}}\nSLA target: {{target}}% | actual: {{actual}}%", p));

            default -> "vi".equals(lang)
                    ? new Rendered(event.getEventType(),
                            interpolate("Event {{eventType}} - entity {{entityType}}:{{entityId}}",
                                    Map.of("eventType", event.getEventType(),
                                           "entityType", event.getEntityType() == null ? "" : event.getEntityType(),
                                           "entityId", event.getEntityId() == null ? "" : event.getEntityId())))
                    : new Rendered(event.getEventType(),
                            interpolate("Event {{eventType}} on {{entityType}}:{{entityId}}",
                                    Map.of("eventType", event.getEventType(),
                                           "entityType", event.getEntityType() == null ? "" : event.getEntityType(),
                                           "entityId", event.getEntityId() == null ? "" : event.getEntityId())));
        };
    }

    private String interpolate(String template, Map<String, Object> ctx) {
        if (template == null) return "";
        String out = template;
        for (Map.Entry<String, Object> e : ctx.entrySet()) {
            String key = "{{" + e.getKey() + "}}";
            String val = e.getValue() == null ? "" : e.getValue().toString();
            out = out.replace(key, val);
        }
        // Clear placeholders còn lại
        return out.replaceAll("\\{\\{[^}]+\\}\\}", "");
    }
}
