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

    /**
     * Gọi POST {base}/docker-detail — phục vụ button "View detail" trên Docker
     * container item trong scan result. Trả về 7 section: system / container /
     * images / networks / volumes / security / compose.
     *
     * @param container Container name (lấy từ DiscoveredApp.service_name = "docker:<name>"),
     *                  có thể null nếu chỉ cần xem system info.
     */
    public JsonNode dockerDetail(ServerHealthSshConfig cfg, String container) {
        ObjectNode body = sshBody(cfg);
        if (container != null && !container.isBlank()) {
            body.put("container", container);
        }
        try {
            return client().post()
                    .uri("/docker-detail")
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.warn("docker_detail_failed status={} body={}",
                    e.getStatusCode(), e.getResponseBodyAsString());
            if (e.getStatusCode().value() == 502) {
                throw new BusinessException("server.probe.ssh_unreachable");
            }
            throw new BusinessException("server.health_check.agent_error");
        } catch (ResourceAccessException e) {
            log.error("docker_detail_io_error", e);
            throw new BusinessException("server.health_check.agent_unreachable");
        }
    }

    /** Build base body (ip, port, user, auth) — share giữa scanApps/dockerDetail. */
    private ObjectNode sshBody(ServerHealthSshConfig cfg) {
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
        return body;
    }

    /**
     * Gọi POST {base}/scan-apps — phục vụ form Application CI: scan server đã có
     * trong CMDB để list app đang chạy (nginx/mysql/redis/docker...).
     * Reuse SSH config từ CMDB (tương tự runCheck), KHÔNG nhận credential ở body.
     */
    public JsonNode scanApps(ServerHealthSshConfig cfg) {
        ObjectNode body = sshBody(cfg);
        try {
            return client().post()
                    .uri("/scan-apps")
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.warn("scan_apps_failed status={} body={}",
                    e.getStatusCode(), e.getResponseBodyAsString());
            if (e.getStatusCode().value() == 502) {
                throw new BusinessException("server.probe.ssh_unreachable");
            }
            throw new BusinessException("server.health_check.agent_error");
        } catch (ResourceAccessException e) {
            log.error("scan_apps_io_error", e);
            throw new BusinessException("server.health_check.agent_unreachable");
        }
    }

    /**
     * Gọi POST {base}/probe — dùng cho button "Lấy cấu hình tự động" trên form
     * khai báo Server inventory. Credential KHÔNG đến từ CMDB (server chưa tồn tại),
     * mà do user gõ trực tiếp ở form.
     */
    public JsonNode probe(ObjectNode body) {
        try {
            return client().post()
                    .uri("/probe")
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.warn("probe_failed status={} body={}", e.getStatusCode(), e.getResponseBodyAsString());
            // 502 từ agent = SSH unreachable; phân biệt với lỗi shape body (422).
            if (e.getStatusCode().value() == 502) {
                throw new BusinessException("server.probe.ssh_unreachable");
            }
            throw new BusinessException("server.probe.agent_error");
        } catch (ResourceAccessException e) {
            log.error("probe_io_error", e);
            throw new BusinessException("server.health_check.agent_unreachable");
        }
    }
}
