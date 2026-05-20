package vn.fpt.agentx.inventory.dashboardv2.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.dashboardv2.dto.DashboardRequest;
import vn.fpt.agentx.inventory.dashboardv2.dto.DashboardResponse;
import vn.fpt.agentx.inventory.dashboardv2.service.CustomDashboardService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/dashboards")
@RequiredArgsConstructor
public class CustomDashboardController {

    private final CustomDashboardService service;

    @GetMapping
    @PreAuthorize("hasAuthority('dashboard.read') or hasRole('ADMIN')")
    public List<DashboardResponse> list() { return service.listVisible(); }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('dashboard.read') or hasRole('ADMIN')")
    public DashboardResponse get(@PathVariable Long id) { return service.getById(id); }

    @GetMapping("/widgets/{widgetId}/data")
    @PreAuthorize("hasAuthority('dashboard.read') or hasRole('ADMIN')")
    public Object widgetData(@PathVariable Long widgetId) { return service.widgetData(widgetId); }

    @PostMapping
    @PreAuthorize("hasAuthority('dashboard.write') or hasRole('ADMIN')")
    public ResponseEntity<DashboardResponse> create(@Valid @RequestBody DashboardRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('dashboard.write') or hasRole('ADMIN')")
    public DashboardResponse update(@PathVariable Long id, @Valid @RequestBody DashboardRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('dashboard.write') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }
}
