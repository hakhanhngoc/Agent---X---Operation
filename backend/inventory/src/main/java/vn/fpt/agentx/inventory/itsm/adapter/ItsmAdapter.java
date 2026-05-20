package vn.fpt.agentx.inventory.itsm.adapter;

import vn.fpt.agentx.inventory.itsm.entity.CiTicketLink;
import vn.fpt.agentx.inventory.itsm.entity.ItsmConfig;

import java.util.Map;

/**
 * Strategy interface cho mỗi loại ITSM backend (Jira / ServiceNow).
 *
 * Mỗi adapter:
 * - {@link #supports} — khai báo loại system
 * - {@link #ping} — test connectivity + auth
 * - {@link #createTicket} — tạo ticket mới, trả về metadata để lưu vào {@link CiTicketLink}
 * - {@link #fetchTicket} — pull lại 1 ticket theo external_id (poll fallback nếu webhook không có)
 * - {@link #parseWebhookPayload} — chuẩn hoá payload inbound từ Jira/SN sang {@link TicketEvent}
 */
public interface ItsmAdapter {

    boolean supports(ItsmConfig.System system);

    void ping(ItsmConfig cfg) throws Exception;

    /**
     * Tạo ticket. {@code ciCode/ciName} dùng để inject context vào body. Trả về snapshot của
     * ticket vừa tạo — caller sẽ persist {@link CiTicketLink}.
     */
    TicketSnapshot createTicket(ItsmConfig cfg, CreateTicketRequest req) throws Exception;

    /**
     * Pull lại trạng thái 1 ticket theo {@code external_id}.
     */
    TicketSnapshot fetchTicket(ItsmConfig cfg, String externalId) throws Exception;

    /**
     * Parse webhook inbound payload. Trả về null nếu payload không phải event quan tâm.
     */
    TicketEvent parseWebhookPayload(ItsmConfig cfg, String rawBody, Map<String, String> headers) throws Exception;

    /**
     * Snapshot 1 ticket dùng chung cho create + fetch + webhook.
     */
    record TicketSnapshot(
            String externalId,
            String externalUrl,
            String title,
            String status,
            CiTicketLink.StatusCategory statusCategory,
            String priority,
            String assignee,
            String reporter,
            String issueType,
            java.time.Instant openedAt,
            java.time.Instant closedAt,
            Map<String, Object> rawPayload
    ) {}

    /**
     * Yêu cầu tạo ticket từ CMDB.
     */
    record CreateTicketRequest(
            String summary,             // tiêu đề
            String description,         // body markdown
            String issueType,           // override default; null = dùng cfg.defaultIssueType
            String priority,            // optional
            String assignee,            // optional
            Map<String, Object> extra,  // pass-through (vd cloud labels)
            Long ciId,
            String ciCode,
            String ciName
    ) {}

    /**
     * Event inbound từ webhook đã được chuẩn hoá.
     */
    record TicketEvent(
            String externalId,
            TicketSnapshot updated,
            EventType type
    ) {
        public enum EventType { CREATED, UPDATED, RESOLVED, CLOSED, DELETED, UNKNOWN }
    }
}
