package vn.fpt.agentx.inventory.lifecycle.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.lifecycle.dto.LifecycleEventResponse;
import vn.fpt.agentx.inventory.lifecycle.dto.LifecycleTransitionRequest;
import vn.fpt.agentx.inventory.lifecycle.service.CiLifecycleService;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/v1/inventory/ci/{ciId}/lifecycle")
@RequiredArgsConstructor
public class CiLifecycleController {

    private final CiLifecycleService service;

    @GetMapping("/history")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public List<LifecycleEventResponse> history(@PathVariable Long ciId) {
        return service.history(ciId);
    }

    @GetMapping("/next-states")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public Set<CiStatus> nextStates(@PathVariable Long ciId) {
        return service.nextStates(ciId);
    }

    @PostMapping("/transition")
    @PreAuthorize("hasAuthority('lifecycle.transition') or hasRole('ADMIN')")
    public LifecycleEventResponse transition(@PathVariable Long ciId,
                                             @Valid @RequestBody LifecycleTransitionRequest req) {
        return service.transition(ciId, req);
    }
}
