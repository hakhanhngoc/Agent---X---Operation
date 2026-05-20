package vn.fpt.agentx.inventory.monitoring.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.monitoring.dto.CiHealthResponse;
import vn.fpt.agentx.inventory.monitoring.dto.CiMonitoringLinkRequest;
import vn.fpt.agentx.inventory.monitoring.dto.CiMonitoringLinkResponse;
import vn.fpt.agentx.inventory.monitoring.service.CiHealthService;
import vn.fpt.agentx.inventory.monitoring.service.MonitoringLinkService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/monitoring")
@RequiredArgsConstructor
public class CiHealthController {

    private final CiHealthService healthService;
    private final MonitoringLinkService linkService;

    @GetMapping("/ci/{ciId}/health")
    @PreAuthorize("hasAuthority('monitoring.read') or hasAuthority('ci.read') or hasRole('ADMIN')")
    public CiHealthResponse health(@PathVariable Long ciId) {
        return healthService.getHealth(ciId);
    }

    @GetMapping("/ci/{ciId}/links")
    @PreAuthorize("hasAuthority('monitoring.read') or hasAuthority('ci.read') or hasRole('ADMIN')")
    public List<CiMonitoringLinkResponse> listLinks(@PathVariable Long ciId) {
        return linkService.listForCi(ciId);
    }

    @PostMapping("/links")
    @PreAuthorize("hasAuthority('monitoring.admin') or hasRole('ADMIN')")
    public ResponseEntity<CiMonitoringLinkResponse> link(@Valid @RequestBody CiMonitoringLinkRequest req) {
        return ResponseEntity.status(201).body(linkService.link(req));
    }

    @DeleteMapping("/links/{linkId}")
    @PreAuthorize("hasAuthority('monitoring.admin') or hasRole('ADMIN')")
    public ResponseEntity<Void> unlink(@PathVariable Long linkId) {
        linkService.unlink(linkId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/sources/{sourceId}/auto-match")
    @PreAuthorize("hasAuthority('monitoring.admin') or hasRole('ADMIN')")
    public Map<String, Object> autoMatch(@PathVariable Long sourceId) {
        MonitoringLinkService.AutoMatchResult r = linkService.autoMatch(sourceId);
        return Map.of(
                "totalTargets", r.totalTargets(),
                "created", r.created(),
                "skipped", r.skipped(),
                "ambiguous", r.ambiguous(),
                "unmatched", r.unmatched()
        );
    }
}
