package vn.fpt.agentx.inventory.contract.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.contract.dto.ContractRequest;
import vn.fpt.agentx.inventory.contract.dto.ContractResponse;
import vn.fpt.agentx.inventory.contract.dto.ContractSearchFilter;
import vn.fpt.agentx.inventory.contract.service.ContractService;

@RestController
@RequestMapping("/api/v1/contracts")
@RequiredArgsConstructor
public class ContractController {

    private final ContractService service;

    @GetMapping
    @PreAuthorize("hasAuthority('contract.read') or hasRole('ADMIN')")
    public PageResponse<ContractResponse> list(@ModelAttribute ContractSearchFilter filter, Pageable pageable) {
        return PageResponse.from(service.search(filter, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('contract.read') or hasRole('ADMIN')")
    public ContractResponse get(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('contract.write') or hasRole('ADMIN')")
    public ResponseEntity<ContractResponse> create(@Valid @RequestBody ContractRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('contract.write') or hasRole('ADMIN')")
    public ContractResponse update(@PathVariable Long id, @Valid @RequestBody ContractRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('contract.delete') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }
}
