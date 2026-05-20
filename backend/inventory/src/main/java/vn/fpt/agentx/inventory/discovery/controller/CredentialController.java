package vn.fpt.agentx.inventory.discovery.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.discovery.dto.CredentialRequest;
import vn.fpt.agentx.inventory.discovery.dto.CredentialResponse;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryCredential;
import vn.fpt.agentx.inventory.discovery.service.CredentialService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/discovery/credentials")
@RequiredArgsConstructor
public class CredentialController {

    private final CredentialService service;

    @GetMapping
    @PreAuthorize("hasAuthority('discovery.admin') or hasRole('ADMIN')")
    public List<CredentialResponse> list() {
        return service.list().stream().map(CredentialResponse::from).toList();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('discovery.admin') or hasRole('ADMIN')")
    public CredentialResponse get(@PathVariable Long id) {
        return CredentialResponse.from(service.get(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('discovery.admin') or hasRole('ADMIN')")
    public ResponseEntity<CredentialResponse> create(@Valid @RequestBody CredentialRequest req) {
        return ResponseEntity.status(201).body(CredentialResponse.from(service.create(toEntity(req))));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('discovery.admin') or hasRole('ADMIN')")
    public CredentialResponse update(@PathVariable Long id, @Valid @RequestBody CredentialRequest req) {
        return CredentialResponse.from(service.update(id, toEntity(req)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('discovery.admin') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    private DiscoveryCredential toEntity(CredentialRequest req) {
        DiscoveryCredential c = new DiscoveryCredential();
        c.setName(req.name());
        c.setCredentialType(req.credentialType());
        c.setEncryptedValue(req.secret());
        c.setUsername(req.username());
        c.setScopeCidr(req.scopeCidr());
        c.setScopeTag(req.scopeTag());
        c.setEnabled(req.enabled());
        return c;
    }
}
