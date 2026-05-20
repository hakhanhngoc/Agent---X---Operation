package vn.fpt.agentx.inventory.rca.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.rca.dto.*;
import vn.fpt.agentx.inventory.rca.service.IncidentService;

@RestController
@RequestMapping("/api/v1/incidents")
@RequiredArgsConstructor
public class IncidentController {

    private final IncidentService service;

    @GetMapping
    @PreAuthorize("hasAuthority('incident.read') or hasRole('ADMIN')")
    public PageResponse<IncidentResponse> list(@ModelAttribute IncidentSearchFilter filter, Pageable pageable) {
        return PageResponse.from(service.search(filter, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('incident.read') or hasRole('ADMIN')")
    public IncidentDetailResponse get(@PathVariable Long id) {
        return service.getDetail(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('incident.write') or hasRole('ADMIN')")
    public ResponseEntity<IncidentResponse> open(@Valid @RequestBody IncidentRequest req) {
        return ResponseEntity.status(201).body(service.open(req));
    }

    @PostMapping("/{id}/comment")
    @PreAuthorize("hasAuthority('incident.write') or hasRole('ADMIN')")
    public IncidentResponse comment(@PathVariable Long id, @Valid @RequestBody IncidentCommentRequest req) {
        return service.comment(id, req.message());
    }

    @PostMapping("/{id}/status")
    @PreAuthorize("hasAuthority('incident.close') or hasRole('ADMIN')")
    public IncidentResponse changeStatus(@PathVariable Long id, @Valid @RequestBody IncidentStatusChangeRequest req) {
        return service.changeStatus(id, req.status(), req.message());
    }

    @PostMapping("/{id}/reevaluate")
    @PreAuthorize("hasAuthority('incident.write') or hasRole('ADMIN')")
    public ResponseEntity<Void> reevaluate(@PathVariable Long id) {
        service.reevaluate(id);
        return ResponseEntity.noContent().build();
    }
}
