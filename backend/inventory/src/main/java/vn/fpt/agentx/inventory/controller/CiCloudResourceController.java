package vn.fpt.agentx.inventory.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.dto.cloudresource.CiCloudResourceCreateRequest;
import vn.fpt.agentx.inventory.dto.cloudresource.CiCloudResourceResponse;
import vn.fpt.agentx.inventory.dto.cloudresource.CiCloudResourceUpdateRequest;
import vn.fpt.agentx.inventory.service.CiCloudResourceService;

@RestController
@RequestMapping("/api/v1/inventory/cloud-resources")
@RequiredArgsConstructor
public class CiCloudResourceController {

    private final CiCloudResourceService service;

    @GetMapping
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public PageResponse<CiCloudResourceResponse> list(@ModelAttribute CiSearchFilter filter, Pageable pageable) {
        return PageResponse.from(service.search(filter, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public CiCloudResourceResponse get(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public ResponseEntity<CiCloudResourceResponse> create(@Valid @RequestBody CiCloudResourceCreateRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public CiCloudResourceResponse update(@PathVariable Long id, @Valid @RequestBody CiCloudResourceUpdateRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.delete') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }
}
