package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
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
import vn.fpt.agentx.inventory.service.CiServerService.ServerHealthSshConfig;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.time.Duration;

/**
 * HTTP client gọi Python Server Health Check Agent (FastAPI :8001).
 *
 * Dùng Spring {@link RestClient} thay cho bare java.net.http.HttpClient để xử lý
 * Content-Type/serialization chuẩn xác (FastAPI strict với body shape).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ServerHealthCheckClient {

    private final ObjectMapper objectMapper;

    @Value("${app.health-check.agent.base-url:http://localhost:8001}")
    private String baseUrl;

    @Value("${app.health-check.agent.timeout-seconds:120}")
    private long timeoutSeconds;

    private RestClient client() {
        return RestClient.builder()
                .baseUrl(baseUrl)
                .defaultHeader("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .requestFactory(simpleClientHttpRequestFactory())
                .build();
    }

    private org.springframework.http.client.SimpleClientHttpRequestFactory simpleClientHttpRequestFactory() {
        org.springframework.http.client.SimpleClientHttpRequestFactory f =
                new org.springframework.http.client.SimpleClientHttpRequestFactory();
        f.setConnectTimeout((int) Duration.ofSeconds(10).toMillis());
        f.setReadTimeout((int) Duration.ofSeconds(timeoutSeconds).toMillis());
        return f;
    }

    /**
     * Gọi POST {base}/check với credential từ CMDB. Trả về cây JSON
     * {@code {history_id, report}} đúng theo schema Python service.
     */
    public JsonNode runCheck(ServerHealthSshConfig cfg) {
        ObjectNode body = objectMapper.createObjectNode();
        body.put("ip", cfg.ip());
        body.put("os_type", cfg.osType());
        body.put("username", cfg.sshUsername());
        body.put("ssh_port", cfg.sshPort());
        if (cfg.hostname() != null) body.put("hostname", cfg.hostname());
        if ("PASSWORD".equals(cfg.sshAuthMethod())) {
            body.put("password", cfg.sshPassword());
        } else {
            body.put("ssh_key_path", cfg.sshKeyPath());
        }

        try {
            return client().post()
                    .uri("/check")
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.warn("health_check_failed status={} body={}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new BusinessException("server.health_check.agent_error");
        } catch (ResourceAccessException e) {
            log.error("health_check_io_error", e);
            throw new BusinessException("server.health_check.agent_unreachable");
        }
    }
}
