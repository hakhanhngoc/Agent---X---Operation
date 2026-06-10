package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.inventory.entity.CiApplication;

import java.time.Duration;

/**
 * HTTP client gọi Python Application Health Check Agent (FastAPI :8003).
 * Probe HTTP URL + TCP port của CiApplication, không lưu credential.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ApplicationHealthCheckClient {

    private final ObjectMapper objectMapper;

    @Value("${app.health-check.app-agent.base-url:http://localhost:8003}")
    private String baseUrl;

    @Value("${app.health-check.app-agent.timeout-seconds:30}")
    private long timeoutSeconds;

    private RestClient client() {
        SimpleClientHttpRequestFactory f = new SimpleClientHttpRequestFactory();
        f.setConnectTimeout((int) Duration.ofSeconds(5).toMillis());
        f.setReadTimeout((int) Duration.ofSeconds(timeoutSeconds).toMillis());
        return RestClient.builder()
                .baseUrl(baseUrl)
                .defaultHeader("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .requestFactory(f)
                .build();
    }

    /**
     * Gọi POST {base}/check với (ciId, url, host, port) lấy từ CMDB.
     * Python agent trả {history_id, report}.
     */
    public JsonNode runCheck(CiApplication app) {
        ObjectNode body = objectMapper.createObjectNode();
        body.put("ci_id", app.getId());
        body.put("ci_code", app.getCode());
        body.put("ci_name", app.getName());
        if (app.getUrl() != null && !app.getUrl().isBlank()) {
            body.put("url", app.getUrl());
        }
        if (app.getHost() != null && !app.getHost().isBlank()) {
            body.put("host", app.getHost());
        }
        if (app.getPort() != null) {
            body.put("port", app.getPort());
        }
        if (app.getContainerName() != null && !app.getContainerName().isBlank()) {
            body.put("container_name", app.getContainerName());
        }
        // V17 — profile + config (pass-through; Python validate enum + shape)
        if (app.getHealthCheckProfile() != null && !app.getHealthCheckProfile().isBlank()) {
            body.put("profile", app.getHealthCheckProfile());
        }
        if (app.getHealthCheckConfig() != null && !app.getHealthCheckConfig().isEmpty()) {
            body.set("config", objectMapper.valueToTree(app.getHealthCheckConfig()));
        }

        try {
            return client().post().uri("/check").body(body).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.warn("app_health_check_failed status={} body={}",
                    e.getStatusCode(), e.getResponseBodyAsString());
            throw new BusinessException("application.health_check.agent_error");
        } catch (ResourceAccessException e) {
            log.error("app_health_check_io_error", e);
            throw new BusinessException("application.health_check.agent_unreachable");
        }
    }

    /** GET {base}/history?limit=N — list summary. */
    public JsonNode history(int limit) {
        try {
            return client().get().uri("/history?limit=" + limit).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException | ResourceAccessException e) {
            log.warn("app_history_failed: {}", e.getMessage());
            throw new BusinessException("application.health_check.agent_unreachable");
        }
    }

    /** GET {base}/history/{id} — full report. */
    public JsonNode historyItem(String id) {
        try {
            return client().get().uri("/history/{id}", id).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) {
                throw new BusinessException("application.health_check.history_not_found");
            }
            throw new BusinessException("application.health_check.agent_error");
        } catch (ResourceAccessException e) {
            throw new BusinessException("application.health_check.agent_unreachable");
        }
    }

    /** DELETE {base}/history/{id}. */
    public void deleteHistoryItem(String id) {
        try {
            client().delete().uri("/history/{id}", id).retrieve().toBodilessEntity();
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) {
                throw new BusinessException("application.health_check.history_not_found");
            }
            throw new BusinessException("application.health_check.agent_error");
        } catch (ResourceAccessException e) {
            throw new BusinessException("application.health_check.agent_unreachable");
        }
    }

    /** GET {base}/health — service liveness, dùng để FE biết agent có chạy không. */
    public JsonNode serviceHealth() {
        try {
            return client().get().uri("/health").retrieve().body(JsonNode.class);
        } catch (RestClientResponseException | ResourceAccessException e) {
            throw new BusinessException("application.health_check.agent_unreachable");
        }
    }
}
