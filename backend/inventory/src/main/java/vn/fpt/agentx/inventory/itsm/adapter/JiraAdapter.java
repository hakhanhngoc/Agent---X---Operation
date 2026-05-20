package vn.fpt.agentx.inventory.itsm.adapter;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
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
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;

/**
 * Jira Cloud REST v3.
 *
 * Auth: Basic ({@code email:api_token}) base64. Email = {@code username}, token = {@code authToken}.
 *
 * Endpoints:
 * - POST /rest/api/3/issue       — create issue
 * - GET  /rest/api/3/issue/{key} — fetch issue
 * - GET  /rest/api/3/myself      — ping
 *
 * Status category mapping:
 * - "To Do"        → OPEN
 * - "In Progress"  → IN_PROGRESS
 * - "Done"         → RESOLVED hoặc CLOSED (theo resolution)
 *
 * Description gửi dưới dạng ADF (Atlassian Document Format) đơn giản hoặc plain text bằng
 * `description.type=doc` content array.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class JiraAdapter implements ItsmAdapter {

    private final ObjectMapper objectMapper;
    private final RestClient client = RestClient.builder().build();

    @Override
    public boolean supports(ItsmConfig.System system) {
        return system == ItsmConfig.System.JIRA;
    }

    @Override
    public void ping(ItsmConfig cfg) throws Exception {
        String url = baseUrl(cfg) + "/rest/api/3/myself";
        var resp = client.get().uri(url)
                .headers(h -> auth(cfg, h))
                .retrieve().toEntity(String.class);
        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("Jira HTTP " + resp.getStatusCode().value());
        }
    }

    @Override
    public TicketSnapshot createTicket(ItsmConfig cfg, CreateTicketRequest req) throws Exception {
        String url = baseUrl(cfg) + "/rest/api/3/issue";
        String projectKey = cfg.getProjectKey();
        if (projectKey == null || projectKey.isBlank()) {
            throw new IllegalStateException("Jira config missing projectKey");
        }
        String issueType = req.issueType() != null && !req.issueType().isBlank()
                ? req.issueType()
                : (cfg.getDefaultIssueType() == null ? "Task" : cfg.getDefaultIssueType());

        ObjectNode body = objectMapper.createObjectNode();
        ObjectNode fields = body.putObject("fields");
        fields.putObject("project").put("key", projectKey);
        fields.putObject("issuetype").put("name", issueType);
        fields.put("summary", req.summary());

        // Description as ADF
        ObjectNode desc = fields.putObject("description");
        desc.put("type", "doc");
        desc.put("version", 1);
        ArrayNode content = desc.putArray("content");
        ObjectNode para = content.addObject();
        para.put("type", "paragraph");
        ArrayNode paraContent = para.putArray("content");
        ObjectNode text = paraContent.addObject();
        text.put("type", "text");
        text.put("text", buildDescriptionText(req));

        if (req.priority() != null) fields.putObject("priority").put("name", req.priority());
        if (req.assignee() != null) fields.putObject("assignee").put("accountId", req.assignee());

        var resp = client.post().uri(url)
                .headers(h -> { auth(cfg, h); h.setContentType(MediaType.APPLICATION_JSON); })
                .body(objectMapper.writeValueAsBytes(body))
                .retrieve().toEntity(String.class);

        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("Jira create HTTP " + resp.getStatusCode().value() + ": " + resp.getBody());
        }
        JsonNode created = objectMapper.readTree(resp.getBody());
        String key = created.path("key").asText();
        return fetchTicket(cfg, key);
    }

    @Override
    public TicketSnapshot fetchTicket(ItsmConfig cfg, String externalId) throws Exception {
        String url = baseUrl(cfg) + "/rest/api/3/issue/" + externalId;
        var resp = client.get().uri(url)
                .headers(h -> auth(cfg, h))
                .retrieve().toEntity(String.class);
        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("Jira fetch HTTP " + resp.getStatusCode().value());
        }
        JsonNode issue = objectMapper.readTree(resp.getBody());
        return toSnapshot(cfg, issue);
    }

    @Override
    public TicketEvent parseWebhookPayload(ItsmConfig cfg, String rawBody, Map<String, String> headers) throws Exception {
        // Jira webhook payload có { "webhookEvent": "jira:issue_updated|created", "issue": {...} }
        JsonNode root = objectMapper.readTree(rawBody);
        JsonNode issue = root.path("issue");
        if (issue.isMissingNode()) return null;

        TicketSnapshot snap = toSnapshot(cfg, issue);
        String evt = root.path("webhookEvent").asText();
        TicketEvent.EventType type = switch (evt) {
            case "jira:issue_created" -> TicketEvent.EventType.CREATED;
            case "jira:issue_updated" -> {
                CiTicketLink.StatusCategory cat = snap.statusCategory();
                if (cat == CiTicketLink.StatusCategory.RESOLVED) yield TicketEvent.EventType.RESOLVED;
                if (cat == CiTicketLink.StatusCategory.CLOSED)   yield TicketEvent.EventType.CLOSED;
                yield TicketEvent.EventType.UPDATED;
            }
            case "jira:issue_deleted" -> TicketEvent.EventType.DELETED;
            default -> TicketEvent.EventType.UNKNOWN;
        };
        return new TicketEvent(snap.externalId(), snap, type);
    }

    private TicketSnapshot toSnapshot(ItsmConfig cfg, JsonNode issue) {
        String key = issue.path("key").asText();
        JsonNode fields = issue.path("fields");
        String summary = fields.path("summary").asText("");
        String statusName = fields.path("status").path("name").asText("");
        String statusCategoryKey = fields.path("status").path("statusCategory").path("key").asText("");
        CiTicketLink.StatusCategory category = switch (statusCategoryKey) {
            case "new", "undefined" -> CiTicketLink.StatusCategory.OPEN;
            case "indeterminate" -> CiTicketLink.StatusCategory.IN_PROGRESS;
            case "done" -> {
                String resolution = fields.path("resolution").path("name").asText("");
                yield "Done".equalsIgnoreCase(resolution) || resolution.isBlank()
                        ? CiTicketLink.StatusCategory.RESOLVED
                        : CiTicketLink.StatusCategory.CLOSED;
            }
            default -> CiTicketLink.StatusCategory.UNKNOWN;
        };

        String priority = fields.path("priority").path("name").asText(null);
        String assignee = fields.path("assignee").path("displayName").asText(null);
        String reporter = fields.path("reporter").path("displayName").asText(null);
        String issueType = fields.path("issuetype").path("name").asText(null);

        Instant openedAt = parseDate(fields.path("created").asText(null));
        Instant closedAt = parseDate(fields.path("resolutiondate").asText(null));

        String url = baseUrl(cfg) + "/browse/" + key;
        Map<String, Object> raw = new HashMap<>();
        raw.put("key", key);
        raw.put("statusName", statusName);
        raw.put("statusCategoryKey", statusCategoryKey);

        return new TicketSnapshot(key, url, summary, statusName, category, priority,
                assignee, reporter, issueType, openedAt, closedAt, raw);
    }

    private static Instant parseDate(String iso) {
        if (iso == null || iso.isBlank()) return null;
        try {
            return OffsetDateTime.parse(iso).toInstant();
        } catch (Exception ex) {
            return null;
        }
    }

    private static String buildDescriptionText(CreateTicketRequest req) {
        StringBuilder sb = new StringBuilder();
        if (req.description() != null) sb.append(req.description()).append("\n\n");
        if (req.ciCode() != null) {
            sb.append("--- CMDB context ---\n");
            sb.append("CI: ").append(req.ciCode()).append(" - ").append(req.ciName()).append("\n");
            sb.append("Internal ID: ").append(req.ciId()).append("\n");
        }
        return sb.toString();
    }

    private static String baseUrl(ItsmConfig cfg) {
        String url = cfg.getBaseUrl();
        if (url.endsWith("/")) url = url.substring(0, url.length() - 1);
        return url;
    }

    private static void auth(ItsmConfig cfg, HttpHeaders h) {
        if (cfg.getUsername() != null && cfg.getAuthToken() != null) {
            String pair = cfg.getUsername() + ":" + cfg.getAuthToken();
            String basic = Base64.getEncoder().encodeToString(pair.getBytes(StandardCharsets.UTF_8));
            h.set("Authorization", "Basic " + basic);
        } else if (cfg.getAuthToken() != null) {
            h.setBearerAuth(cfg.getAuthToken());
        }
        h.setAccept(java.util.List.of(MediaType.APPLICATION_JSON));
    }
}
