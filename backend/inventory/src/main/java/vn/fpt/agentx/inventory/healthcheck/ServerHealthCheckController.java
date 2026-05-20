package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.inventory.service.CiServerService;
import vn.fpt.agentx.inventory.service.CiServerService.ServerHealthSshConfig;

/**
 * Endpoint trigger Health Check cho 1 Server CI — dùng SSH credentials đã lưu
 * trong CMDB, KHÔNG cần user nhập lại.
 */
@RestController
@RequestMapping("/api/v1/inventory/servers/{id}/health-check")
@RequiredArgsConstructor
public class ServerHealthCheckController {

    private final CiServerService serverService;
    private final ServerHealthCheckClient client;

    @PostMapping
    @PreAuthorize("hasAuthority('server.health_check.run') or hasRole('ADMIN')")
    public ResponseEntity<JsonNode> runCheck(@PathVariable Long id) {
        ServerHealthSshConfig cfg = serverService.getSshConfig(id);
        if (cfg == null) {
            throw new BusinessException("server.health_check.ssh_not_configured");
        }
        JsonNode result = client.runCheck(cfg);
        return ResponseEntity.ok(result);
    }
}
