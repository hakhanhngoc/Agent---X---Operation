package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.inventory.service.CiServerService;
import vn.fpt.agentx.inventory.service.CiServerService.ServerHealthSshConfig;

/**
 * Scan ra danh sách application đang chạy trên 1 Server CI đã có.
 *
 * Phục vụ form khai báo Application CI: user chọn server → BE đọc SSH config
 * từ CMDB → gọi Python agent /scan-apps → trả về list app.
 *
 * Cần permission ci.read (xem được server) — KHÔNG cần ci.write vì chỉ scan,
 * không tạo CI.
 */
@RestController
@RequestMapping("/api/v1/inventory/servers/{id}/scan-apps")
@RequiredArgsConstructor
public class ServerAppScanController {

    private final CiServerService serverService;
    private final ServerHealthCheckClient client;

    @PostMapping
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public ResponseEntity<JsonNode> scan(@PathVariable Long id) {
        ServerHealthSshConfig cfg = serverService.getSshConfig(id);
        if (cfg == null) {
            throw new BusinessException("server.health_check.ssh_not_configured");
        }
        return ResponseEntity.ok(client.scanApps(cfg));
    }

    /**
     * View detail cho 1 Docker container — proxy tới agent /docker-detail.
     * Body: {"container": "<container_name>"} (lấy từ DiscoveredApp.service_name
     * có prefix "docker:"). Nếu container null/empty, agent trả về system info
     * (không có container section).
     */
    @PostMapping("/docker-detail")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public ResponseEntity<JsonNode> dockerDetail(
            @PathVariable Long id,
            @RequestBody(required = false) DockerDetailRequest req
    ) {
        ServerHealthSshConfig cfg = serverService.getSshConfig(id);
        if (cfg == null) {
            throw new BusinessException("server.health_check.ssh_not_configured");
        }
        String container = (req != null) ? req.container() : null;
        return ResponseEntity.ok(client.dockerDetail(cfg, container));
    }

    public record DockerDetailRequest(String container) {}
}
