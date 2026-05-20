package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.inventory.service.CiDatabaseService;
import vn.fpt.agentx.inventory.service.CiDatabaseService.DatabaseClusterConfig;

/**
 * Trigger Health Check cho 1 Database CI — dùng credential + cluster config
 * đã lưu trong CMDB.
 *
 * Nếu CI có db_cluster_name → BE gom các CI cùng cluster lại thành cluster check.
 * Nếu không → standalone (1 node).
 */
@RestController
@RequestMapping("/api/v1/inventory/databases/{id}/health-check")
@RequiredArgsConstructor
public class DatabaseHealthCheckController {

    private final CiDatabaseService dbService;
    private final DatabaseHealthCheckClient client;

    @PostMapping
    @PreAuthorize("hasAuthority('db.health_check.run') or hasRole('ADMIN')")
    public ResponseEntity<JsonNode> runCheck(@PathVariable Long id) {
        DatabaseClusterConfig cfg = dbService.getClusterConfig(id);
        if (cfg == null) {
            throw new BusinessException("db.health_check.credentials_not_configured");
        }
        JsonNode result = client.runCheck(cfg);
        return ResponseEntity.ok(result);
    }
}
