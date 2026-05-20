package vn.fpt.agentx.inventory.monitoring.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.monitoring.dto.MonitoringSourceRequest;
import vn.fpt.agentx.inventory.monitoring.dto.MonitoringSourceResponse;
import vn.fpt.agentx.inventory.monitoring.service.MonitoringSourceService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/monitoring/sources")
@RequiredArgsConstructor
public class MonitoringSourceController {

    private final MonitoringSourceService service;

    @GetMapping
    @PreAuthorize("hasAuthority('monitoring.admin') or hasRole('ADMIN')")
    public List<MonitoringSourceResponse> list() { return service.list(); }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('monitoring.admin') or hasRole('ADMIN')")
    public MonitoringSourceResponse get(@PathVariable Long id) { return service.getById(id); }

    @PostMapping
    @PreAuthorize("hasAuthority('monitoring.admin') or hasRole('ADMIN')")
    public ResponseEntity<MonitoringSourceResponse> create(@Valid @RequestBody MonitoringSourceRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('monitoring.admin') or hasRole('ADMIN')")
    public MonitoringSourceResponse update(@PathVariable Long id, @Valid @RequestBody MonitoringSourceRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('monitoring.admin') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/test")
    @PreAuthorize("hasAuthority('monitoring.admin') or hasRole('ADMIN')")
    public Map<String, Boolean> test(@PathVariable Long id) {
        service.testConnection(id);
        return Map.of("ok", true);
    }
}
