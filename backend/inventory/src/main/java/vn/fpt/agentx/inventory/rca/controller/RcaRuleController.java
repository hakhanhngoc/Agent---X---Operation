package vn.fpt.agentx.inventory.rca.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.rca.dto.RcaRuleRequest;
import vn.fpt.agentx.inventory.rca.dto.RcaRuleResponse;
import vn.fpt.agentx.inventory.rca.entity.RcaRule;
import vn.fpt.agentx.inventory.rca.service.RcaRuleService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/rca-rules")
@RequiredArgsConstructor
public class RcaRuleController {

    private final RcaRuleService service;

    @GetMapping
    @PreAuthorize("hasAuthority('rca.admin') or hasRole('ADMIN')")
    public List<RcaRuleResponse> list() { return service.list(); }

    @GetMapping("/strategies")
    @PreAuthorize("hasAuthority('rca.admin') or hasRole('ADMIN')")
    public RcaRule.Strategy[] strategies() { return RcaRule.Strategy.values(); }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('rca.admin') or hasRole('ADMIN')")
    public RcaRuleResponse get(@PathVariable Long id) { return service.getById(id); }

    @PostMapping
    @PreAuthorize("hasAuthority('rca.admin') or hasRole('ADMIN')")
    public ResponseEntity<RcaRuleResponse> create(@Valid @RequestBody RcaRuleRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('rca.admin') or hasRole('ADMIN')")
    public RcaRuleResponse update(@PathVariable Long id, @Valid @RequestBody RcaRuleRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('rca.admin') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
