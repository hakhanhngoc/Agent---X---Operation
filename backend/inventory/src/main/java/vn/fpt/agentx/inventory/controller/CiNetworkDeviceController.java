package vn.fpt.agentx.inventory.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.dto.networkdevice.CiNetworkDeviceCreateRequest;
import vn.fpt.agentx.inventory.dto.networkdevice.CiNetworkDeviceResponse;
import vn.fpt.agentx.inventory.dto.networkdevice.CiNetworkDeviceUpdateRequest;
import vn.fpt.agentx.inventory.service.CiNetworkDeviceService;

@RestController
@RequestMapping("/api/v1/inventory/network-devices")
@RequiredArgsConstructor
public class CiNetworkDeviceController {

    private final CiNetworkDeviceService service;

    @GetMapping
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public PageResponse<CiNetworkDeviceResponse> list(@ModelAttribute CiSearchFilter filter, Pageable pageable) {
        return PageResponse.from(service.search(filter, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public CiNetworkDeviceResponse get(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public ResponseEntity<CiNetworkDeviceResponse> create(@Valid @RequestBody CiNetworkDeviceCreateRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public CiNetworkDeviceResponse update(@PathVariable Long id, @Valid @RequestBody CiNetworkDeviceUpdateRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.delete') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }
}
