package vn.fpt.agentx.auth.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.auth.dto.AuthProviderRequest;
import vn.fpt.agentx.auth.dto.AuthProviderResponse;
import vn.fpt.agentx.auth.entity.AuthProvider;
import vn.fpt.agentx.auth.service.AuthProviderService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth/providers")
@RequiredArgsConstructor
public class AuthProviderController {

    private final AuthProviderService service;

    @GetMapping
    @PreAuthorize("hasAuthority('auth_provider.admin') or hasRole('ADMIN')")
    public List<AuthProviderResponse> list() {
        return service.list().stream().map(AuthProviderResponse::from).toList();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('auth_provider.admin') or hasRole('ADMIN')")
    public AuthProviderResponse get(@PathVariable Long id) {
        return AuthProviderResponse.from(service.get(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('auth_provider.admin') or hasRole('ADMIN')")
    public ResponseEntity<AuthProviderResponse> create(@Valid @RequestBody AuthProviderRequest req) {
        return ResponseEntity.status(201).body(AuthProviderResponse.from(service.create(toEntity(req))));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('auth_provider.admin') or hasRole('ADMIN')")
    public AuthProviderResponse update(@PathVariable Long id, @Valid @RequestBody AuthProviderRequest req) {
        return AuthProviderResponse.from(service.update(id, toEntity(req)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('auth_provider.admin') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/test")
    @PreAuthorize("hasAuthority('auth_provider.admin') or hasRole('ADMIN')")
    public Map<String, Object> test(@PathVariable Long id) {
        AuthProviderService.TestResult r = service.test(id);
        return Map.of("ok", r.ok(), "message", r.message());
    }

    private AuthProvider toEntity(AuthProviderRequest req) {
        AuthProvider p = new AuthProvider();
        p.setCode(req.code());
        p.setDisplayName(req.displayName());
        p.setProviderType(req.providerType());
        if (req.enabled() != null) p.setEnabled(req.enabled());
        p.setSamlEntityId(req.samlEntityId());
        p.setSamlSsoUrl(req.samlSsoUrl());
        p.setSamlSloUrl(req.samlSloUrl());
        p.setSamlSigningCert(req.samlSigningCert());
        p.setLdapUrl(req.ldapUrl());
        p.setLdapBaseDn(req.ldapBaseDn());
        p.setLdapUserDnPattern(req.ldapUserDnPattern());
        p.setLdapBindDn(req.ldapBindDn());
        p.setLdapBindPassword(req.ldapBindPassword());
        p.setLdapGroupSearchBase(req.ldapGroupSearchBase());
        p.setLdapSyncCron(req.ldapSyncCron());
        p.setAttributeMapping(req.attributeMapping());
        p.setGroupRoleMapping(req.groupRoleMapping());
        if (req.autoProvision() != null) p.setAutoProvision(req.autoProvision());
        p.setDefaultRoles(req.defaultRoles());
        return p;
    }
}
