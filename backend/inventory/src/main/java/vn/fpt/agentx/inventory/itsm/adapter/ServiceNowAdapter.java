package vn.fpt.agentx.inventory.itsm.adapter;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import vn.fpt.agentx.inventory.itsm.entity.CiTicketLink;
import vn.fpt.agentx.inventory.itsm.entity.ItsmConfig;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;

/**
 * ServiceNow Table API.
 *
 * - Auth: Basic ({@code username:password}). Token-based OAuth2 sẽ thêm ở Phase 9.
 * - Table mặc định = {@code projectKey} (vd "incident").
 * - Endpoint: {@code /api/now/table/{table}}
 * - State mapping (incident table):
 *   - 1 (New) / 2 (Assigned) / 3 (In Progress) → OPEN / IN_PROGRESS
 *   - 6 (Resolved) → RESOLVED
 *   - 7 (Closed) → CLOSED
 *
 * Body field tối thiểu: `short_description`, `description`, `priority`, `assigned_to`.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class ServiceNowAdapter implements ItsmAdapter {

    private final ObjectMapper objectMapper;
    private final RestClient client = RestClient.builder().build();

    private static final DateTimeFormatter SN_DT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @Override
    public boolean supports(ItsmConfig.System system) {
        return system == ItsmConfig.System.SERVICENOW;
    }

    @Override
    public void ping(ItsmConfig cfg) throws Exception {
        // GET 1 row test
        String table = table(cfg);
        String url = baseUrl(cfg) + "/api/now/table/" + table + "?sysparm_limit=1";
        var resp = client.get().uri(url).headers(h -> auth(cfg, h))
                .retrieve().toEntity(String.class);
        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("ServiceNow HTTP " + resp.getStatusCode().value());
        }
    }

    @Override
    public TicketSnapshot createTicket(ItsmConfig cfg, CreateTicketRequest req) throws Exception {
        String table = table(cfg);
        String url = baseUrl(cfg) + "/api/now/table/" + table;

        ObjectNode body = objectMapper.createObjectNode();
        body.put("short_description", req.summary());
        body.put("description", buildDescription(req));
        if (req.priority() != null) body.put("priority", req.priority());
        if (req.assignee() != null) body.put("assigned_to", req.assignee());
        if (req.ciCode() != null) body.put("cmdb_ci", req.ciCode());

        var resp = client.post().uri(url)
                .headers(h -> { auth(cfg, h); h.setContentType(MediaType.APPLICATION_JSON); })
                .body(objectMapper.writeValueAsBytes(body))
                .retrieve().toEntity(String.class);
        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("ServiceNow create HTTP " + resp.getStatusCode().value() + ": " + resp.getBody());
        }
        JsonNode created = objectMapper.readTree(resp.getBody()).path("result");
        return toSnapshot(cfg, created);
    }

    @Override
    public TicketSnapshot fetchTicket(ItsmConfig cfg, String externalId) throws Exception {
        String table = table(cfg);
        String url = baseUrl(cfg) + "/api/now/table/" + table + "/" + externalId;
        var resp = client.get().uri(url).headers(h -> auth(cfg, h))
                .retrieve().toEntity(String.class);
        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("ServiceNow fetch HTTP " + resp.getStatusCode().value());
        }
        JsonNode root = objectMapper.readTree(resp.getBody()).path("result");
        return toSnapshot(cfg, root);
    }

    @Override
    public TicketEvent parseWebhookPayload(ItsmConfig cfg, String rawBody, Map<String, String> headers) throws Exception {
        // SN business rule webhook gửi POST JSON với toàn bộ record. Có thể wrap trong "result".
        JsonNode root = objectMapper.readTree(rawBody);
        JsonNode record = root.has("result") ? root.path("result") : root;
        if (record.isMissingNode() || !record.has("sys_id")) return null;
        TicketSnapshot snap = toSnapshot(cfg, record);
        TicketEvent.EventType type = switch (snap.statusCategory()) {
            case RESOLVED -> TicketEvent.EventType.RESOLVED;
            case CLOSED -> TicketEvent.EventType.CLOSED;
            default -> TicketEvent.EventType.UPDATED;
        };
        return new TicketEvent(snap.externalId(), snap, type);
    }

    private TicketSnapshot toSnapshot(ItsmConfig cfg, JsonNode r) {
        String sysId = r.path("sys_id").asText();
        String number = r.path("number").asText(sysId);
        String summary = r.path("short_description").asText("");
        String state = r.path("state").asText("");
        CiTicketLink.StatusCategory category = mapState(state);

        String priority = r.path("priority").asText(null);
        String assignee = r.path("assigned_to").path("display_value").asText(
                r.path("assigned_to").asText(null));
        String reporter = r.path("opened_by").path("display_value").asText(
                r.path("opened_by").asText(null));
        Instant opened = parseDt(r.path("opened_at").asText(null));
        Instant closed = parseDt(r.path("closed_at").asText(null));
        if (closed == null) closed = parseDt(r.path("resolved_at").asText(null));

        String url = baseUrl(cfg) + "/" + table(cfg) + ".do?sys_id=" + sysId;
        Map<String, Object> raw = new HashMap<>();
        raw.put("sys_id", sysId);
        raw.put("number", number);
        raw.put("state", state);

        return new TicketSnapshot(sysId, url, summary, state, category, priority,
                assignee, reporter, "incident", opened, closed, raw);
    }

    private static CiTicketLink.StatusCategory mapState(String state) {
        return switch (state) {
            case "1", "2" -> CiTicketLink.StatusCategory.OPEN;
            case "3", "4" -> CiTicketLink.StatusCategory.IN_PROGRESS;
            case "6" -> CiTicketLink.StatusCategory.RESOLVED;
            case "7", "8" -> CiTicketLink.StatusCategory.CLOSED;
            default -> CiTicketLink.StatusCategory.UNKNOWN;
        };
    }

    private static Instant parseDt(String s) {
        if (s == null || s.isBlank()) return null;
        try {
            return LocalDateTime.parse(s, SN_DT).toInstant(ZoneOffset.UTC);
        } catch (Exception ex) {
            return null;
        }
    }

    private static String table(ItsmConfig cfg) {
        return (cfg.getProjectKey() == null || cfg.getProjectKey().isBlank())
                ? "incident" : cfg.getProjectKey();
    }

    private static String baseUrl(ItsmConfig cfg) {
        String url = cfg.getBaseUrl();
        if (url.endsWith("/")) url = url.substring(0, url.length() - 1);
        return url;
    }

    private static String buildDescription(CreateTicketRequest req) {
        StringBuilder sb = new StringBuilder();
        if (req.description() != null) sb.append(req.description()).append("\n\n");
        if (req.ciCode() != null) {
            sb.append("--- CMDB context ---\n");
            sb.append("CI: ").append(req.ciCode()).append(" - ").append(req.ciName()).append("\n");
            sb.append("Internal ID: ").append(req.ciId()).append("\n");
        }
        return sb.toString();
    }

    private static void auth(ItsmConfig cfg, HttpHeaders h) {
        if (cfg.getUsername() != null && cfg.getPasswordEnc() != null) {
            String pair = cfg.getUsername() + ":" + cfg.getPasswordEnc();
            String basic = Base64.getEncoder().encodeToString(pair.getBytes(StandardCharsets.UTF_8));
            h.set("Authorization", "Basic " + basic);
        } else if (cfg.getAuthToken() != null) {
            h.setBearerAuth(cfg.getAuthToken());
        }
        h.setAccept(java.util.List.of(MediaType.APPLICATION_JSON));
    }
}
