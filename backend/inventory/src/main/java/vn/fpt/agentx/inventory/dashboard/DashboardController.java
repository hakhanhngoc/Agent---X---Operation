package vn.fpt.agentx.inventory.dashboard;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardService service;

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public DashboardStatsResponse stats() {
        return service.stats();
    }
}
