package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.entity.CiApplication;
import vn.fpt.agentx.inventory.service.CiApplicationService;

@RestController
@RequestMapping("/api/v1/agents/kafka")
@RequiredArgsConstructor
public class KafkaHealthCheckController {

    private final CiApplicationService applicationService;
    private final KafkaHealthCheckClient client;

    @PostMapping("/ci/{id}/check")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public ResponseEntity<JsonNode> runCheck(@PathVariable Long id) {
        CiApplication app = applicationService.getEntity(id);
        return ResponseEntity.ok(client.runCheck(app));
    }

    @GetMapping("/health")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public ResponseEntity<JsonNode> serviceHealth() {
        return ResponseEntity.ok(client.serviceHealth());
    }

    @GetMapping("/history")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public ResponseEntity<JsonNode> history(@RequestParam(defaultValue = "50") int limit) {
        return ResponseEntity.ok(client.history(limit));
    }

    @GetMapping("/history/{id}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public ResponseEntity<JsonNode> historyItem(@PathVariable String id) {
        return ResponseEntity.ok(client.historyItem(id));
    }

    @DeleteMapping("/history/{id}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public ResponseEntity<Void> deleteHistory(@PathVariable String id) {
        client.deleteHistoryItem(id);
        return ResponseEntity.noContent().build();
    }
}
