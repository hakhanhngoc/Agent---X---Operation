package vn.fpt.agentx.auth.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.entity.AuthProvider;
import vn.fpt.agentx.auth.repository.AuthProviderRepository;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;

import java.time.Instant;
import java.util.List;

/**
 * Quản lý {@link AuthProvider} — SAML/LDAP/OIDC provider config.
 *
 * Pilot: chỉ CRUD config. Phase 9.5 sẽ:
 * - Spring SAML2: dùng provider config để dynamic build {@code RelyingPartyRegistration}
 * - LDAP: dùng provider config build {@code LdapContextSource} + scheduled sync
 *
 * Secret fields (saml_signing_cert, ldap_bind_password) chỉ visible cho ADMIN; pilot lưu
 * plaintext, phase 9.5 migrate sang Vault.
 */
@Service
@RequiredArgsConstructor
public class AuthProviderService {

    private final AuthProviderRepository repo;

    @Transactional(readOnly = true)
    public List<AuthProvider> list() {
        return repo.findByDeletedAtIsNullOrderByCreatedAtDesc();
    }

    @Transactional(readOnly = true)
    public AuthProvider get(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("auth_provider", id));
    }

    @Transactional
    public AuthProvider create(AuthProvider req) {
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        req.setId(null);
        req.setCreatedAt(Instant.now());
        req.setCreatedBy(actor);
        req.setUpdatedAt(Instant.now());
        req.setUpdatedBy(actor);
        return repo.save(req);
    }

    @Transactional
    public AuthProvider update(Long id, AuthProvider req) {
        AuthProvider existing = get(id);
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        existing.setCode(req.getCode());
        existing.setDisplayName(req.getDisplayName());
        existing.setProviderType(req.getProviderType());
        existing.setEnabled(req.getEnabled());
        existing.setSamlEntityId(req.getSamlEntityId());
        existing.setSamlSsoUrl(req.getSamlSsoUrl());
        existing.setSamlSloUrl(req.getSamlSloUrl());
        if (req.getSamlSigningCert() != null) existing.setSamlSigningCert(req.getSamlSigningCert());
        existing.setLdapUrl(req.getLdapUrl());
        existing.setLdapBaseDn(req.getLdapBaseDn());
        existing.setLdapUserDnPattern(req.getLdapUserDnPattern());
        existing.setLdapBindDn(req.getLdapBindDn());
        if (req.getLdapBindPassword() != null) existing.setLdapBindPassword(req.getLdapBindPassword());
        existing.setLdapGroupSearchBase(req.getLdapGroupSearchBase());
        existing.setLdapSyncCron(req.getLdapSyncCron());
        if (req.getAttributeMapping() != null) existing.setAttributeMapping(req.getAttributeMapping());
        if (req.getGroupRoleMapping() != null) existing.setGroupRoleMapping(req.getGroupRoleMapping());
        if (req.getAutoProvision() != null) existing.setAutoProvision(req.getAutoProvision());
        existing.setDefaultRoles(req.getDefaultRoles());
        existing.setUpdatedAt(Instant.now());
        existing.setUpdatedBy(actor);
        return repo.save(existing);
    }

    @Transactional
    public void delete(Long id) {
        AuthProvider p = get(id);
        if ("LOCAL".equals(p.getCode())) {
            throw new IllegalStateException("Cannot delete LOCAL provider");
        }
        p.setDeletedAt(Instant.now());
        repo.save(p);
    }

    /** Stub cho phase 9.5 — test connection. */
    public TestResult test(Long id) {
        AuthProvider p = get(id);
        return switch (p.getProviderType()) {
            case LOCAL -> new TestResult(true, "Local provider (no external connection)");
            case SAML -> new TestResult(false, "SAML test chưa implement ở pilot. Phase 9.5 sẽ thêm fetch metadata + verify cert.");
            case LDAP -> new TestResult(false, "LDAP test chưa implement ở pilot. Phase 9.5 sẽ thêm bind test.");
            case OIDC -> new TestResult(false, "OIDC test chưa implement ở pilot.");
        };
    }

    public record TestResult(boolean ok, String message) {}
}
