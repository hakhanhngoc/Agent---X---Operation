package vn.fpt.agentx.inventory.discovery.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.discovery.dto.FindingResponse;
import vn.fpt.agentx.inventory.discovery.dto.SessionRequest;
import vn.fpt.agentx.inventory.discovery.dto.SessionResponse;
import vn.fpt.agentx.inventory.discovery.repository.DiscoverySessionRepository;
import vn.fpt.agentx.inventory.discovery.service.ApplyService;
import vn.fpt.agentx.inventory.discovery.service.DiscoveryService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/discovery/sessions")
@RequiredArgsConstructor
public class DiscoverySessionController {

    private final DiscoveryService discoveryService;
    private final DiscoverySessionRepository sessionRepo;
    private final ApplyService applyService;

    @GetMapping
    @PreAuthorize("hasAuthority('discovery.read') or hasRole('ADMIN')")
    public PageResponse<SessionResponse> list(@RequestParam(defaultValue = "0") int page,
                                               @RequestParam(defaultValue = "25") int size) {
        return PageResponse.from(sessionRepo.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size))
                .map(SessionResponse::from));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('discovery.read') or hasRole('ADMIN')")
    public SessionResponse get(@PathVariable Long id) {
        return SessionResponse.from(discoveryService.get(id));
    }

    @GetMapping("/{id}/findings")
    @PreAuthorize("hasAuthority('discovery.read') or hasRole('ADMIN')")
    public List<FindingResponse> findings(@PathVariable Long id) {
        return discoveryService.findings(id).stream().map(FindingResponse::from).toList();
    }

    @PostMapping
    @PreAuthorize("hasAuthority('discovery.write') or hasRole('ADMIN')")
    public ResponseEntity<SessionResponse> run(@Valid @RequestBody SessionRequest req) {
        var s = discoveryService.createAndRun(req.name(), req.probeType(),
                req.targetScope(), req.credentialId(), req.input());
        return ResponseEntity.status(201).body(SessionResponse.from(s));
    }

    @PostMapping("/findings/{findingId}/apply")
    @PreAuthorize("hasAuthority('discovery.apply') or hasRole('ADMIN')")
    public Map<String, String> applyOne(@PathVariable Long findingId) {
        return Map.of("action", applyService.applyOne(findingId).name());
    }

    @PostMapping("/findings/apply-batch")
    @PreAuthorize("hasAuthority('discovery.apply') or hasRole('ADMIN')")
    public Map<String, Integer> applyBatch(@RequestBody Map<String, List<Long>> body) {
        List<Long> ids = body.getOrDefault("findingIds", List.of());
        return applyService.applyMany(ids);
    }

    @PostMapping("/findings/{findingId}/ignore")
    @PreAuthorize("hasAuthority('discovery.apply') or hasRole('ADMIN')")
    public ResponseEntity<Void> ignore(@PathVariable Long findingId) {
        discoveryService.ignoreFinding(findingId);
        return ResponseEntity.noContent().build();
    }
}
