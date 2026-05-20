package vn.fpt.agentx.inventory.monitoring.source;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import vn.fpt.agentx.inventory.monitoring.entity.CiHealthSnapshot;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Zabbix REST API ({@code /api_jsonrpc.php}) — protocol JSON-RPC 2.0.
 *
 * Auth:
 * - Zabbix 5.4+ chấp nhận {@code Authorization: Bearer <api_token>} (preferred, dùng {@code auth_token})
 * - Cũ hơn: {@code user.login} → trả về session token đặt vào field {@code auth} (chưa support ở pilot)
 *
 * Endpoint dùng:
 * - {@code host.get} — list host (selectInterfaces, selectInventory để lấy IP/hostname)
 * - {@code trigger.get} — list trigger đang fire của 1 host
 *
 * Health derivation rule:
 * - Có trigger priority ≥ HIGH đang fire → DOWN/ERROR
 * - Có trigger MEDIUM/WARNING fire   → DEGRADED/WARNING
 * - Không có trigger nào fire        → UP/INFO
 * - Lỗi gọi API                      → UNKNOWN/INFO
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class ZabbixSource implements MonitoringSource {

    private final ObjectMapper objectMapper;
    private final RestClient client = RestClient.builder().build();

    @Override
    public boolean supports(MonitoringSourceEntity.Type type) {
        return type == MonitoringSourceEntity.Type.ZABBIX;
    }

    @Override
    public void ping(MonitoringSourceEntity src) throws Exception {
        // apiinfo.version doesn't require auth
        ObjectNode req = baseRequest(src, "apiinfo.version");
        req.putObject("params");
        JsonNode resp = call(src, req);
        if (!resp.has("result")) throw new RuntimeException("Unexpected Zabbix ping response");
    }

    @Override
    public List<DiscoveredTarget> discoverTargets(MonitoringSourceEntity src) throws Exception {
        ObjectNode req = baseRequest(src, "host.get");
        ObjectNode params = req.putObject("params");
        params.putArray("output").add("hostid").add("host").add("name");
        params.putArray("selectInterfaces").add("ip").add("dns").add("main");
        params.put("monitored_hosts", true);

        JsonNode resp = call(src, req);
        JsonNode result = resp.path("result");
        if (!result.isArray()) return List.of();

        List<DiscoveredTarget> out = new ArrayList<>();
        for (JsonNode host : result) {
            String hostid = host.path("hostid").asText();
            String name = host.path("name").asText();
            String hostname = host.path("host").asText();
            String ip = null;
            JsonNode interfaces = host.path("interfaces");
            if (interfaces.isArray()) {
                for (JsonNode iface : interfaces) {
                    if (iface.path("main").asInt() == 1) { ip = iface.path("ip").asText(null); break; }
                }
            }
            out.add(new DiscoveredTarget(hostid, name, hostname, ip));
        }
        return out;
    }

    @Override
    public HealthReading fetchHealth(MonitoringSourceEntity src, String externalRef) throws Exception {
        // Lấy trigger đang fire (value=1) của host
        ObjectNode req = baseRequest(src, "trigger.get");
        ObjectNode params = req.putObject("params");
        params.putArray("hostids").add(externalRef);
        params.put("only_true", true);             // chỉ trigger đang fire
        params.put("active", true);
        params.put("skipDependent", true);
        params.putArray("output").add("triggerid").add("description").add("priority").add("value");

        JsonNode resp = call(src, req);
        JsonNode result = resp.path("result");
        int highSeverity = 0;
        int medSeverity = 0;
        List<String> messages = new ArrayList<>();
        if (result.isArray()) {
            for (JsonNode tr : result) {
                int pri = tr.path("priority").asInt(0);
                if (tr.path("value").asInt(0) != 1) continue;
                if (pri >= 4) highSeverity++;
                else if (pri >= 2) medSeverity++;
                if (messages.size() < 5) messages.add(tr.path("description").asText());
            }
        }
        Map<String, Object> metrics = new HashMap<>();
        metrics.put("activeTriggersHigh", highSeverity);
        metrics.put("activeTriggersMedium", medSeverity);

        if (highSeverity > 0) {
            return new HealthReading(CiHealthSnapshot.Status.DOWN, CiHealthSnapshot.Severity.ERROR,
                    String.join("; ", messages), metrics);
        }
        if (medSeverity > 0) {
            return new HealthReading(CiHealthSnapshot.Status.DEGRADED, CiHealthSnapshot.Severity.WARNING,
                    String.join("; ", messages), metrics);
        }
        return new HealthReading(CiHealthSnapshot.Status.UP, CiHealthSnapshot.Severity.INFO,
                "No active triggers", metrics);
    }

    private ObjectNode baseRequest(MonitoringSourceEntity src, String method) {
        ObjectNode req = objectMapper.createObjectNode();
        req.put("jsonrpc", "2.0");
        req.put("method", method);
        req.put("id", System.nanoTime());
        return req;
    }

    private JsonNode call(MonitoringSourceEntity src, ObjectNode body) throws Exception {
        String url = src.getBaseUrl();
        if (!url.endsWith("api_jsonrpc.php")) {
            if (!url.endsWith("/")) url += "/";
            url += "api_jsonrpc.php";
        }
        var spec = client.post()
                .uri(url)
                .contentType(MediaType.APPLICATION_JSON);
        if (src.getAuthToken() != null && !src.getAuthToken().isBlank()) {
            spec = spec.header("Authorization", "Bearer " + src.getAuthToken());
        }
        var resp = spec.body(objectMapper.writeValueAsBytes(body))
                .retrieve()
                .toEntity(String.class);
        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("Zabbix HTTP " + resp.getStatusCode().value());
        }
        JsonNode json = objectMapper.readTree(resp.getBody());
        if (json.has("error")) {
            throw new RuntimeException("Zabbix error: " + json.path("error").path("data").asText());
        }
        return json;
    }
}
