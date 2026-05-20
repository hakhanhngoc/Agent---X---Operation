package vn.fpt.agentx.inventory.itsm.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.itsm.dto.ItsmConfigRequest;
import vn.fpt.agentx.inventory.itsm.dto.ItsmConfigResponse;
import vn.fpt.agentx.inventory.itsm.service.ItsmConfigService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/itsm/configs")
@RequiredArgsConstructor
public class ItsmConfigController {

    private final ItsmConfigService service;

    @GetMapping
    @PreAuthorize("hasAuthority('itsm.admin') or hasRole('ADMIN')")
    public List<ItsmConfigResponse> list() { return service.list(); }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('itsm.admin') or hasRole('ADMIN')")
    public ItsmConfigResponse get(@PathVariable Long id) { return service.getById(id); }

    @PostMapping
    @PreAuthorize("hasAuthority('itsm.admin') or hasRole('ADMIN')")
    public ResponseEntity<ItsmConfigResponse> create(@Valid @RequestBody ItsmConfigRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('itsm.admin') or hasRole('ADMIN')")
    public ItsmConfigResponse update(@PathVariable Long id, @Valid @RequestBody ItsmConfigRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('itsm.admin') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/test")
    @PreAuthorize("hasAuthority('itsm.admin') or hasRole('ADMIN')")
    public Map<String, Boolean> test(@PathVariable Long id) {
        service.test(id);
        return Map.of("ok", true);
    }
}
