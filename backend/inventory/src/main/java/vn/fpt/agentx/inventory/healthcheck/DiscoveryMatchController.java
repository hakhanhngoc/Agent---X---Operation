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
import vn.fpt.agentx.inventory.healthcheck.DiscoveryMatchService.AppInput;
import vn.fpt.agentx.inventory.healthcheck.DiscoveryMatchService.MatchResponse;

import java.util.ArrayList;
import java.util.List;

/**
 * Match danh sách app phát hiện (từ /scan-apps) với CI có sẵn trong CMDB.
 *
 * Phục vụ UI /inventory/discovery: sau khi scan ra apps, FE gọi endpoint này để
 * biết app nào đã có CI tương ứng → hiển thị "Xem chi tiết", app nào chưa →
 * cho phép "Tạo mới".
 *
 * Permission: ci.read (đọc CMDB) — KHÔNG mutate gì.
 */
@RestController
@RequestMapping("/api/v1/inventory/servers/{id}/match-discovered")
@RequiredArgsConstructor
public class DiscoveryMatchController {

    private final DiscoveryMatchService service;

    /**
     * Body shape (snake_case theo Python scan output):
     * <pre>
     * {
     *   "apps": [
     *     {"name": "PostgreSQL", "kind": "DATABASE", "service_name": "postgresql",
     *      "version": "16.10", "port": 5433, "install_path": null},
     *     ...
     *   ]
     * }
     * </pre>
     */
    @PostMapping
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public ResponseEntity<MatchResponse> match(@PathVariable Long id, @RequestBody JsonNode body) {
        if (body == null) {
            throw new BusinessException("inventory.discovery.invalid_request");
        }
        JsonNode appsNode = body.get("apps");
        if (appsNode == null || !appsNode.isArray()) {
            throw new BusinessException("inventory.discovery.invalid_request");
        }
        List<AppInput> apps = new ArrayList<>(appsNode.size());
        for (JsonNode n : appsNode) {
            apps.add(new AppInput(
                    text(n, "name"),
                    text(n, "kind"),
                    text(n, "service_name"),
                    n.path("port").isInt() ? n.path("port").asInt() : null,
                    text(n, "install_path"),
                    text(n, "container_name")
            ));
        }
        return ResponseEntity.ok(service.match(id, apps));
    }

    private static String text(JsonNode n, String field) {
        JsonNode v = n.path(field);
        return v.isMissingNode() || v.isNull() ? null : v.asText();
    }
}
