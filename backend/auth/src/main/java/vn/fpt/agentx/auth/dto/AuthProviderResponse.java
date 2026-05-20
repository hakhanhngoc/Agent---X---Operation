package vn.fpt.agentx.auth.dto;

import vn.fpt.agentx.auth.entity.AuthProvider;

import java.time.Instant;
import java.util.Map;

public record AuthProviderResponse(
        Long id,
        String code,
        String displayName,
        AuthProvider.ProviderType providerType,
        Boolean enabled,
        String samlEntityId,
        String samlSsoUrl,
        String samlSloUrl,
        Boolean hasSamlCert,
        String ldapUrl,
        String ldapBaseDn,
        String ldapUserDnPattern,
        String ldapBindDn,
        Boolean hasLdapPassword,
        String ldapGroupSearchBase,
        String ldapSyncCron,
        Map<String, Object> attributeMapping,
        Map<String, Object> groupRoleMapping,
        Boolean autoProvision,
        String defaultRoles,
        Instant createdAt,
        Instant updatedAt
) {
    public static AuthProviderResponse from(AuthProvider p) {
        return new AuthProviderResponse(
                p.getId(), p.getCode(), p.getDisplayName(), p.getProviderType(), p.getEnabled(),
                p.getSamlEntityId(), p.getSamlSsoUrl(), p.getSamlSloUrl(),
                p.getSamlSigningCert() != null && !p.getSamlSigningCert().isBlank(),
                p.getLdapUrl(), p.getLdapBaseDn(), p.getLdapUserDnPattern(), p.getLdapBindDn(),
                p.getLdapBindPassword() != null && !p.getLdapBindPassword().isBlank(),
                p.getLdapGroupSearchBase(), p.getLdapSyncCron(),
                p.getAttributeMapping(), p.getGroupRoleMapping(),
                p.getAutoProvision(), p.getDefaultRoles(),
                p.getCreatedAt(), p.getUpdatedAt());
    }
}
