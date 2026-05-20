package vn.fpt.agentx.inventory.rca.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.rca.dto.RunbookRequest;
import vn.fpt.agentx.inventory.rca.dto.RunbookResponse;
import vn.fpt.agentx.inventory.rca.service.RunbookService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/runbooks")
@RequiredArgsConstructor
public class RunbookController {

    private final RunbookService service;

    @GetMapping
    @PreAuthorize("hasAuthority('runbook.read') or hasRole('ADMIN')")
    public PageResponse<RunbookResponse> list(@RequestParam(required = false) String q,
                                               @RequestParam(required = false) String resourceType,
                                               Pageable pageable) {
        return PageResponse.from(service.search(q, resourceType, pageable));
    }

    @GetMapping("/by-resource-type/{resourceType}")
    @PreAuthorize("hasAuthority('runbook.read') or hasRole('ADMIN')")
    public List<RunbookResponse> forResourceType(@PathVariable String resourceType) {
        return service.listForResourceType(resourceType);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('runbook.read') or hasRole('ADMIN')")
    public RunbookResponse get(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('runbook.write') or hasRole('ADMIN')")
    public ResponseEntity<RunbookResponse> create(@Valid @RequestBody RunbookRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('runbook.write') or hasRole('ADMIN')")
    public RunbookResponse update(@PathVariable Long id, @Valid @RequestBody RunbookRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('runbook.delete') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }
}
