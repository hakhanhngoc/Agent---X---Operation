package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.inventory.dto.server.ServerProbeRequest;

/**
 * Endpoint phục vụ button "Lấy cấu hình tự động" trên form khai báo Server.
 *
 * Khác với {@link ServerHealthCheckController} (probe theo {id} đã lưu CMDB),
 * controller này nhận credential trực tiếp từ FE vì server CHƯA tồn tại lúc khai báo.
 * Cần quyền {@code ci.write} (cùng quyền với việc tạo server).
 */
@RestController
@RequestMapping("/api/v1/inventory/servers/probe")
@RequiredArgsConstructor
public class ServerProbeController {

    private final ServerHealthCheckClient client;
    private final ObjectMapper objectMapper;

    @PostMapping
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public JsonNode probe(@Valid @RequestBody ServerProbeRequest req) {
        String method = req.authMethodOrDefault();
        // PASSWORD cần password; SSH_KEY cần ssh_key_path. Validate sớm để FE thấy 4xx rõ hơn 502.
        if ("PASSWORD".equals(method) && (req.sshPassword() == null || req.sshPassword().isBlank())) {
            throw new BusinessException("server.probe.password_required");
        }
        if ("SSH_KEY".equals(method) && (req.sshKeyPath() == null || req.sshKeyPath().isBlank())) {
            throw new BusinessException("server.probe.key_path_required");
        }

        ObjectNode body = objectMapper.createObjectNode();
        body.put("ip", req.ip());
        body.put("os_type", "linux");
        body.put("username", req.sshUsername());
        body.put("ssh_port", req.sshPortOrDefault());
        if ("PASSWORD".equals(method)) {
            body.put("password", req.sshPassword());
        } else {
            body.put("ssh_key_path", req.sshKeyPath());
        }
        return client.probe(body);
    }
}
