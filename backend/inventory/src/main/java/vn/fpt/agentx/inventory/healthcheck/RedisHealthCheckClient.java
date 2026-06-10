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
import java.util.Map;

/**
 * HTTP client gọi Python Redis Health Agent (FastAPI :8005). Probe sâu hơn
 * REDIS_PING profile của app-agent: INFO all sections, SLOWLOG, CLIENT LIST,
 * replication / cluster topology.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class RedisHealthCheckClient {

    private final ObjectMapper objectMapper;

    @Value("${app.health-check.redis-agent.base-url:http://localhost:8005}")
    private String baseUrl;

    @Value("${app.health-check.redis-agent.timeout-seconds:30}")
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
     * Build body from CMDB + optional per-CI config in healthCheckConfig JSONB:
     *   { "password": "...", "username": "...", "db": 0, "cluster_mode": false,
     *     "use_tls": false, "max_used_memory_mb": 1024, "max_connected_clients": 500 }
     */
    public JsonNode runCheck(CiApplication app) {
        if (app.getHost() == null || app.getHost().isBlank()) {
            throw new BusinessException("redis.health_check.no_host");
        }
        if (app.getPort() == null) {
            throw new BusinessException("redis.health_check.no_port");
        }

        ObjectNode body = objectMapper.createObjectNode();
        body.put("ci_id", app.getId());
        body.put("ci_code", app.getCode());
        body.put("ci_name", app.getName());
        body.put("host", app.getHost());
        body.put("port", app.getPort());

        Map<String, Object> cfg = app.getHealthCheckConfig();
        if (cfg != null) {
            mergeIfPresent(body, "password", cfg.get("password"));
            mergeIfPresent(body, "username", cfg.get("username"));
            mergeIfPresent(body, "db", cfg.get("db"));
            mergeIfPresent(body, "cluster_mode", cfg.get("cluster_mode"));
            mergeIfPresent(body, "use_tls", cfg.get("use_tls"));
            mergeIfPresent(body, "max_used_memory_mb", cfg.get("max_used_memory_mb"));
            mergeIfPresent(body, "max_connected_clients", cfg.get("max_connected_clients"));
            mergeIfPresent(body, "slowlog_top", cfg.get("slowlog_top"));
            mergeIfPresent(body, "client_list_top", cfg.get("client_list_top"));
            mergeIfPresent(body, "timeout_seconds", cfg.get("timeout_seconds"));
        }

        try {
            return client().post().uri("/check").body(body).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.warn("redis_health_check_failed status={} body={}",
                    e.getStatusCode(), e.getResponseBodyAsString());
            throw new BusinessException("redis.health_check.agent_error");
        } catch (ResourceAccessException e) {
            log.error("redis_health_check_io_error", e);
            throw new BusinessException("redis.health_check.agent_unreachable");
        }
    }

    public JsonNode history(int limit) {
        try {
            return client().get().uri("/history?limit=" + limit).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException | ResourceAccessException e) {
            throw new BusinessException("redis.health_check.agent_unreachable");
        }
    }

    public JsonNode historyItem(String id) {
        try {
            return client().get().uri("/history/{id}", id).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) {
                throw new BusinessException("redis.health_check.history_not_found");
            }
            throw new BusinessException("redis.health_check.agent_error");
        } catch (ResourceAccessException e) {
            throw new BusinessException("redis.health_check.agent_unreachable");
        }
    }

    public void deleteHistoryItem(String id) {
        try {
            client().delete().uri("/history/{id}", id).retrieve().toBodilessEntity();
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) {
                throw new BusinessException("redis.health_check.history_not_found");
            }
            throw new BusinessException("redis.health_check.agent_error");
        } catch (ResourceAccessException e) {
            throw new BusinessException("redis.health_check.agent_unreachable");
        }
    }

    public JsonNode serviceHealth() {
        try {
            return client().get().uri("/health").retrieve().body(JsonNode.class);
        } catch (RestClientResponseException | ResourceAccessException e) {
            throw new BusinessException("redis.health_check.agent_unreachable");
        }
    }

    private void mergeIfPresent(ObjectNode body, String key, Object val) {
        if (val == null) return;
        body.set(key, objectMapper.valueToTree(val));
    }
}
