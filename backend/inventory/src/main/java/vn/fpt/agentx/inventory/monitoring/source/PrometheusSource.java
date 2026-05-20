package vn.fpt.agentx.inventory.monitoring.source;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import vn.fpt.agentx.inventory.monitoring.entity.CiHealthSnapshot;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Prometheus HTTP API.
 *
 * Discovery: dùng query {@code up} → trả về tất cả target có {@code instance} + {@code job}.
 * Auto-match: external_ref = "{job}|{instance}", parse instance lấy hostname:port.
 *
 * Fetch health: dùng {@code up{instance="...",job="..."}} → value 1 = UP, 0 = DOWN.
 * Optional alert query: {@code ALERTS{alertstate="firing",instance="..."}} để xác định DEGRADED.
 *
 * Auth:
 * - bearer token: {@code auth_token}
 * - basic auth: {@code username} + {@code password_enc}
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class PrometheusSource implements MonitoringSource {

    private final ObjectMapper objectMapper;
    private final RestClient client = RestClient.builder().build();

    @Override
    public boolean supports(MonitoringSourceEntity.Type type) {
        return type == MonitoringSourceEntity.Type.PROMETHEUS;
    }

    @Override
    public void ping(MonitoringSourceEntity src) throws Exception {
        // GET /-/healthy hoặc /api/v1/status/buildinfo
        String url = baseApi(src) + "/status/buildinfo";
        var resp = client.get().uri(url)
                .headers(h -> applyAuth(src, h))
                .retrieve().toEntity(String.class);
        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("Prometheus HTTP " + resp.getStatusCode().value());
        }
    }

    @Override
    public List<DiscoveredTarget> discoverTargets(MonitoringSourceEntity src) throws Exception {
        JsonNode result = query(src, "up");
        if (!result.isArray()) return List.of();

        Set<String> seen = new HashSet<>();
        List<DiscoveredTarget> out = new ArrayList<>();
        for (JsonNode r : result) {
            JsonNode metric = r.path("metric");
            String job = metric.path("job").asText("default");
            String instance = metric.path("instance").asText("");
            String key = job + "|" + instance;
            if (instance.isBlank() || !seen.add(key)) continue;

            String hostname = instance;
            String ip = null;
            int colon = instance.indexOf(':');
            if (colon > 0) hostname = instance.substring(0, colon);
            if (looksLikeIp(hostname)) {
                ip = hostname;
                hostname = null;
            }
            out.add(new DiscoveredTarget(key, instance + " (" + job + ")", hostname, ip));
        }
        return out;
    }

    @Override
    public HealthReading fetchHealth(MonitoringSourceEntity src, String externalRef) throws Exception {
        // externalRef = "job|instance"
        int bar = externalRef.indexOf('|');
        if (bar < 0) return HealthReading.unknown("Invalid Prometheus ref: " + externalRef);
        String job = externalRef.substring(0, bar);
        String instance = externalRef.substring(bar + 1);

        String labelFilter = "instance=\"" + instance + "\",job=\"" + job + "\"";
        JsonNode upResult = query(src, "up{" + labelFilter + "}");
        Map<String, Object> metrics = new HashMap<>();
        boolean isUp = false;
        if (upResult.isArray() && upResult.size() > 0) {
            JsonNode val = upResult.get(0).path("value");
            if (val.isArray() && val.size() == 2) {
                String v = val.get(1).asText();
                isUp = "1".equals(v);
                metrics.put("up", isUp ? 1 : 0);
            }
        } else {
            return HealthReading.unknown("No `up` metric for " + externalRef);
        }

        if (!isUp) {
            return new HealthReading(CiHealthSnapshot.Status.DOWN, CiHealthSnapshot.Severity.ERROR,
                    "Prometheus reports target down", metrics);
        }

        // Check firing alerts
        try {
            JsonNode alerts = query(src, "ALERTS{alertstate=\"firing\"," + labelFilter + "}");
            int firing = alerts.isArray() ? alerts.size() : 0;
            metrics.put("firingAlerts", firing);
            if (firing > 0) {
                return new HealthReading(CiHealthSnapshot.Status.DEGRADED, CiHealthSnapshot.Severity.WARNING,
                        firing + " firing alert(s)", metrics);
            }
        } catch (Exception alertErr) {
            log.debug("Alert query failed (non-fatal): {}", alertErr.getMessage());
        }
        return new HealthReading(CiHealthSnapshot.Status.UP, CiHealthSnapshot.Severity.INFO,
                "All clear", metrics);
    }

    private JsonNode query(MonitoringSourceEntity src, String promql) throws Exception {
        String url = UriComponentsBuilder.fromUriString(baseApi(src) + "/query")
                .queryParam("query", promql)
                .build().encode().toUriString();
        var resp = client.get().uri(url)
                .headers(h -> applyAuth(src, h))
                .retrieve().toEntity(String.class);
        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("Prometheus HTTP " + resp.getStatusCode().value());
        }
        JsonNode json = objectMapper.readTree(resp.getBody());
        if (!"success".equals(json.path("status").asText())) {
            throw new RuntimeException("Prometheus error: " + json.path("errorType").asText());
        }
        return json.path("data").path("result");
    }

    private static String baseApi(MonitoringSourceEntity src) {
        String url = src.getBaseUrl();
        if (url.endsWith("/")) url = url.substring(0, url.length() - 1);
        if (!url.endsWith("/api/v1")) url += "/api/v1";
        return url;
    }

    private static void applyAuth(MonitoringSourceEntity src, org.springframework.http.HttpHeaders h) {
        if (src.getAuthToken() != null && !src.getAuthToken().isBlank()) {
            h.setBearerAuth(src.getAuthToken());
        } else if (src.getUsername() != null && !src.getUsername().isBlank()) {
            h.setBasicAuth(src.getUsername(), src.getPasswordEnc() == null ? "" : src.getPasswordEnc());
        }
    }

    private static boolean looksLikeIp(String s) {
        if (s == null) return false;
        return s.matches("\\d{1,3}(\\.\\d{1,3}){3}");
    }
}
