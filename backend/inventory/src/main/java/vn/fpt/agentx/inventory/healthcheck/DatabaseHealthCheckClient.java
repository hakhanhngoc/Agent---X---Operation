package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.inventory.service.CiDatabaseService.DatabaseClusterConfig;
import vn.fpt.agentx.inventory.service.CiDatabaseService.DatabaseClusterNode;

import java.time.Duration;

/**
 * HTTP client gọi Python Database Health Check Agent (FastAPI :8002).
 *
 * Pattern giống ServerHealthCheckClient — dùng Spring RestClient, build payload
 * trùng schema DatabaseClusterInput của db-agent.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class DatabaseHealthCheckClient {

    private final ObjectMapper objectMapper;

    @Value("${app.health-check.db-agent.base-url:http://localhost:8002}")
    private String baseUrl;

    @Value("${app.health-check.db-agent.timeout-seconds:180}")
    private long timeoutSeconds;

    private RestClient client() {
        return RestClient.builder()
                .baseUrl(baseUrl)
                .defaultHeader("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .requestFactory(requestFactory())
                .build();
    }

    private org.springframework.http.client.SimpleClientHttpRequestFactory requestFactory() {
        org.springframework.http.client.SimpleClientHttpRequestFactory f =
                new org.springframework.http.client.SimpleClientHttpRequestFactory();
        f.setConnectTimeout((int) Duration.ofSeconds(10).toMillis());
        f.setReadTimeout((int) Duration.ofSeconds(timeoutSeconds).toMillis());
        return f;
    }

    public JsonNode runCheck(DatabaseClusterConfig cfg) {
        ObjectNode body = objectMapper.createObjectNode();
        body.put("db_type", cfg.dbType());
        body.put("topology", cfg.topology());
        body.put("cluster_name", cfg.clusterName());
        body.put("environment", cfg.environment());
        body.put("expected_node_count", cfg.expectedNodeCount());

        ArrayNode nodes = body.putArray("nodes");
        for (DatabaseClusterNode n : cfg.nodes()) {
            ObjectNode node = nodes.addObject();
            node.put("host", n.host());
            if (n.port() != null) node.put("port", n.port());
            if (n.database() != null) node.put("database", n.database());
            if (n.instanceName() != null) node.put("instance_name", n.instanceName());
            if (n.role() != null) node.put("role", n.role());
            if (n.nodeName() != null) node.put("node_name", n.nodeName());
        }

        ObjectNode creds = body.putObject("db_credentials");
        creds.put("username", cfg.monitoringUsername());
        creds.put("password", cfg.monitoringPassword());

        try {
            return client().post()
                    .uri("/check")
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.warn("db_health_check_failed status={} body={}",
                    e.getStatusCode(), e.getResponseBodyAsString());
            throw new BusinessException("db.health_check.agent_error");
        } catch (ResourceAccessException e) {
            log.error("db_health_check_io_error", e);
            throw new BusinessException("db.health_check.agent_unreachable");
        }
    }

    /**
     * Gọi POST {base}/probe — phục vụ button "Lấy cấu hình tự động" trên form
     * khai báo Database CI. Credential do user nhập trực tiếp (DB chưa tồn tại
     * trong CMDB).
     */
    public JsonNode probe(ObjectNode body) {
        try {
            return client().post()
                    .uri("/probe")
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.warn("db_probe_failed status={} body={}",
                    e.getStatusCode(), e.getResponseBodyAsString());
            if (e.getStatusCode().value() == 502) {
                throw new BusinessException("db.probe.unreachable");
            }
            throw new BusinessException("db.probe.agent_error");
        } catch (ResourceAccessException e) {
            log.error("db_probe_io_error", e);
            throw new BusinessException("db.health_check.agent_unreachable");
        }
    }
}
