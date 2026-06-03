package vn.fpt.agentx.inventory.serviceinv.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.serviceinv.dto.ServiceSpecificationRequest;
import vn.fpt.agentx.inventory.serviceinv.dto.ServiceSpecificationResponse;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceSpecification;
import vn.fpt.agentx.inventory.serviceinv.service.ServiceSpecificationService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/service-specifications")
@RequiredArgsConstructor
public class ServiceSpecificationController {

    private final ServiceSpecificationService service;

    @GetMapping
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public PageResponse<ServiceSpecificationResponse> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) ServiceSpecification.SpecType type,
            @RequestParam(required = false) Boolean isActive,
            Pageable pageable) {
        return PageResponse.from(service.search(q, type, isActive, pageable));
    }

    @GetMapping("/active")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public List<ServiceSpecificationResponse> listActiveByType(@RequestParam ServiceSpecification.SpecType type) {
        return service.findActiveByType(type);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public ServiceSpecificationResponse get(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('service.admin') or hasRole('ADMIN')")
    public ResponseEntity<ServiceSpecificationResponse> create(@Valid @RequestBody ServiceSpecificationRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('service.admin') or hasRole('ADMIN')")
    public ServiceSpecificationResponse update(@PathVariable Long id, @Valid @RequestBody ServiceSpecificationRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('service.admin') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }
}
