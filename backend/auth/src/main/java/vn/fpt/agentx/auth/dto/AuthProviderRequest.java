package vn.fpt.agentx.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.auth.entity.AuthProvider;

import java.util.Map;

public record AuthProviderRequest(
        @NotBlank @Size(max = 64) String code,
        @NotBlank @Size(max = 255) String displayName,
        @NotNull AuthProvider.ProviderType providerType,
        Boolean enabled,

        @Size(max = 512) String samlEntityId,
        @Size(max = 512) String samlSsoUrl,
        @Size(max = 512) String samlSloUrl,
        String samlSigningCert,

        @Size(max = 512) String ldapUrl,
        @Size(max = 512) String ldapBaseDn,
        @Size(max = 512) String ldapUserDnPattern,
        @Size(max = 512) String ldapBindDn,
        @Size(max = 512) String ldapBindPassword,
        @Size(max = 512) String ldapGroupSearchBase,
        @Size(max = 64) String ldapSyncCron,

        Map<String, Object> attributeMapping,
        Map<String, Object> groupRoleMapping,
        Boolean autoProvision,
        String defaultRoles
) {}
