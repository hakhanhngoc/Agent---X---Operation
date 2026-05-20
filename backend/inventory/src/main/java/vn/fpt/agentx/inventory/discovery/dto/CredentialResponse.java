package vn.fpt.agentx.inventory.discovery.dto;

import vn.fpt.agentx.inventory.discovery.entity.DiscoveryCredential;

import java.time.Instant;

public record CredentialResponse(
        Long id,
        String name,
        DiscoveryCredential.CredentialType credentialType,
        Boolean hasSecret,
        String username,
        String scopeCidr,
        String scopeTag,
        Boolean enabled,
        Instant createdAt,
        Instant updatedAt
) {
    public static CredentialResponse from(DiscoveryCredential c) {
        return new CredentialResponse(
                c.getId(), c.getName(), c.getCredentialType(),
                c.getEncryptedValue() != null && !c.getEncryptedValue().isBlank(),
                c.getUsername(), c.getScopeCidr(), c.getScopeTag(),
                c.getEnabled(), c.getCreatedAt(), c.getUpdatedAt());
    }
}
