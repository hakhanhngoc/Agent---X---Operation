package vn.fpt.agentx.inventory.serviceinv.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.serviceinv.dto.*;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceRelationship;
import vn.fpt.agentx.inventory.serviceinv.service.ServiceHealthService;
import vn.fpt.agentx.inventory.serviceinv.service.ServiceInventoryService;
import vn.fpt.agentx.inventory.serviceinv.service.ServiceSlaService;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/v1/services")
@RequiredArgsConstructor
public class ServiceController {

    private final ServiceInventoryService service;
    private final ServiceHealthService healthService;
    private final ServiceSlaService slaService;

    // ---------------- CRUD ----------------

    @GetMapping
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public PageResponse<ServiceResponse> list(@ModelAttribute ServiceSearchFilter filter, Pageable pageable) {
        return PageResponse.from(service.search(filter, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public ServiceResponse get(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('service.write') or hasRole('ADMIN')")
    public ResponseEntity<ServiceResponse> create(@Valid @RequestBody ServiceRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('service.write') or hasRole('ADMIN')")
    public ServiceResponse update(@PathVariable Long id, @Valid @RequestBody ServiceRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('service.delete') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }

    // ---------------- Link Service × CI ----------------

    @GetMapping("/{id}/cis")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public List<ServiceCiLinkResponse> listCis(@PathVariable Long id) {
        return service.listCis(id);
    }

    @PostMapping("/{id}/cis")
    @PreAuthorize("hasAuthority('service.write') or hasRole('ADMIN')")
    public ResponseEntity<ServiceCiLinkResponse> linkCi(@PathVariable Long id, @Valid @RequestBody ServiceCiLinkRequest req) {
        return ResponseEntity.status(201).body(service.linkCi(id, req));
    }

    @DeleteMapping("/{id}/cis/{linkId}")
    @PreAuthorize("hasAuthority('service.write') or hasRole('ADMIN')")
    public ResponseEntity<Void> unlinkCi(@PathVariable Long id, @PathVariable Long linkId) {
        service.unlinkCi(id, linkId);
        return ResponseEntity.noContent().build();
    }

    // ---------------- Children ----------------

    @PostMapping("/{id}/children")
    @PreAuthorize("hasAuthority('service.write') or hasRole('ADMIN')")
    public ResponseEntity<Void> addChild(@PathVariable Long id, @Valid @RequestBody ServiceRelationshipRequest req) {
        service.linkChild(id, req);
        return ResponseEntity.status(201).build();
    }

    @DeleteMapping("/{id}/children/{childId}")
    @PreAuthorize("hasAuthority('service.write') or hasRole('ADMIN')")
    public ResponseEntity<Void> removeChild(@PathVariable Long id,
                                            @PathVariable Long childId,
                                            @RequestParam(required = false) ServiceRelationship.RelationType relationType) {
        service.unlinkChild(id, childId, relationType);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/tree")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public ServiceTreeNode getTree(@PathVariable Long id) {
        return service.getTree(id);
    }

    // ---------------- State machine ----------------

    @GetMapping("/{id}/next-states")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public Set<ServiceInstance.State> nextStates(@PathVariable Long id) {
        return service.nextStates(id);
    }

    @PostMapping("/{id}/transition")
    @PreAuthorize("hasAuthority('service.transition') or hasRole('ADMIN')")
    public ServiceResponse transition(@PathVariable Long id, @Valid @RequestBody ServiceTransitionRequest req) {
        return service.transition(id, req, SecurityUtils.hasRole("ADMIN"));
    }

    @GetMapping("/{id}/state-history")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public List<ServiceStateHistoryResponse> stateHistory(@PathVariable Long id) {
        return service.getStateHistory(id);
    }

    // ---------------- Health + SLA ----------------

    @GetMapping("/{id}/health")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public ServiceHealthResponse health(@PathVariable Long id) {
        return healthService.getHealth(id);
    }

    @GetMapping("/{id}/sla-history")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public List<ServiceSlaHistoryResponse> slaHistory(@PathVariable Long id) {
        return slaService.getHistory(id);
    }

    // ---------------- Lookup: services using a CI ----------------

    @GetMapping("/by-ci/{ciId}")
    @PreAuthorize("hasAuthority('service.read') or hasRole('ADMIN')")
    public List<ServiceResponse> findByCi(@PathVariable Long ciId) {
        return service.findServicesUsingCi(ciId);
    }
}
