package vn.fpt.agentx.inventory.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.dto.server.CiServerCreateRequest;
import vn.fpt.agentx.inventory.dto.server.CiServerResponse;
import vn.fpt.agentx.inventory.dto.server.CiServerUpdateRequest;
import vn.fpt.agentx.inventory.service.CiServerService;

@RestController
@RequestMapping("/api/v1/inventory/servers")
@RequiredArgsConstructor
public class CiServerController {

    private final CiServerService service;

    @GetMapping
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public PageResponse<CiServerResponse> list(@ModelAttribute CiSearchFilter filter, Pageable pageable) {
        return PageResponse.from(service.search(filter, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public CiServerResponse get(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public ResponseEntity<CiServerResponse> create(@Valid @RequestBody CiServerCreateRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public CiServerResponse update(@PathVariable Long id, @Valid @RequestBody CiServerUpdateRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.delete') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }
}
