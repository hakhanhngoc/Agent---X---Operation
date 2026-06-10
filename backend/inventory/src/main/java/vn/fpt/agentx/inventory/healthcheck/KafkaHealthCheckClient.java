package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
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
import java.util.List;
import java.util.Map;

/**
 * HTTP client gọi Python Kafka Health Agent (FastAPI :8004). Lấy cluster
 * metadata + topics + consumer groups + lag.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class KafkaHealthCheckClient {

    private final ObjectMapper objectMapper;

    @Value("${app.health-check.kafka-agent.base-url:http://localhost:8004}")
    private String baseUrl;

    @Value("${app.health-check.kafka-agent.timeout-seconds:60}")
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
     *   { "bootstrap_servers": ["b1:9092","b2:9092"],
     *     "security_protocol": "SASL_SSL", "sasl_mechanism": "SCRAM-SHA-256",
     *     "sasl_username": "...", "sasl_password": "...",
     *     "topic_limit": 200, "max_lag_warn": 10000, "max_lag_critical": 100000 }
     * Nếu không có bootstrap_servers thì rơi về host+port (mặc định 9092).
     */
    public JsonNode runCheck(CiApplication app) {
        ObjectNode body = objectMapper.createObjectNode();
        body.put("ci_id", app.getId());
        body.put("ci_code", app.getCode());
        body.put("ci_name", app.getName());

        boolean hasBootstrap = false;
        Map<String, Object> cfg = app.getHealthCheckConfig();
        if (cfg != null) {
            Object bs = cfg.get("bootstrap_servers");
            if (bs instanceof List<?> list && !list.isEmpty()) {
                ArrayNode arr = body.putArray("bootstrap_servers");
                for (Object o : list) arr.add(String.valueOf(o));
                hasBootstrap = true;
            }
            mergeIfPresent(body, "security_protocol", cfg.get("security_protocol"));
            mergeIfPresent(body, "sasl_mechanism", cfg.get("sasl_mechanism"));
            mergeIfPresent(body, "sasl_username", cfg.get("sasl_username"));
            mergeIfPresent(body, "sasl_password", cfg.get("sasl_password"));
            mergeIfPresent(body, "ssl_check_hostname", cfg.get("ssl_check_hostname"));
            mergeIfPresent(body, "topic_limit", cfg.get("topic_limit"));
            mergeIfPresent(body, "max_lag_warn", cfg.get("max_lag_warn"));
            mergeIfPresent(body, "max_lag_critical", cfg.get("max_lag_critical"));
            mergeIfPresent(body, "max_urp_warn", cfg.get("max_urp_warn"));
            mergeIfPresent(body, "max_offline_partitions", cfg.get("max_offline_partitions"));
            mergeIfPresent(body, "timeout_seconds", cfg.get("timeout_seconds"));
        }

        if (!hasBootstrap) {
            if (app.getHost() == null || app.getHost().isBlank()) {
                throw new BusinessException("kafka.health_check.no_bootstrap");
            }
            body.put("host", app.getHost());
            body.put("port", app.getPort() != null ? app.getPort() : 9092);
        }

        try {
            return client().post().uri("/check").body(body).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.warn("kafka_health_check_failed status={} body={}",
                    e.getStatusCode(), e.getResponseBodyAsString());
            throw new BusinessException("kafka.health_check.agent_error");
        } catch (ResourceAccessException e) {
            log.error("kafka_health_check_io_error", e);
            throw new BusinessException("kafka.health_check.agent_unreachable");
        }
    }

    public JsonNode history(int limit) {
        try {
            return client().get().uri("/history?limit=" + limit).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException | ResourceAccessException e) {
            throw new BusinessException("kafka.health_check.agent_unreachable");
        }
    }

    public JsonNode historyItem(String id) {
        try {
            return client().get().uri("/history/{id}", id).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) {
                throw new BusinessException("kafka.health_check.history_not_found");
            }
            throw new BusinessException("kafka.health_check.agent_error");
        } catch (ResourceAccessException e) {
            throw new BusinessException("kafka.health_check.agent_unreachable");
        }
    }

    public void deleteHistoryItem(String id) {
        try {
            client().delete().uri("/history/{id}", id).retrieve().toBodilessEntity();
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) {
                throw new BusinessException("kafka.health_check.history_not_found");
            }
            throw new BusinessException("kafka.health_check.agent_error");
        } catch (ResourceAccessException e) {
            throw new BusinessException("kafka.health_check.agent_unreachable");
        }
    }

    public JsonNode serviceHealth() {
        try {
            return client().get().uri("/health").retrieve().body(JsonNode.class);
        } catch (RestClientResponseException | ResourceAccessException e) {
            throw new BusinessException("kafka.health_check.agent_unreachable");
        }
    }

    private void mergeIfPresent(ObjectNode body, String key, Object val) {
        if (val == null) return;
        body.set(key, objectMapper.valueToTree(val));
    }
}
