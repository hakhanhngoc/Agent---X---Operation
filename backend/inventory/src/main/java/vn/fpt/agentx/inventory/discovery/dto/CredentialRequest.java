package vn.fpt.agentx.inventory.discovery.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryCredential;

public record CredentialRequest(
        @NotBlank @Size(max = 128) String name,
        @NotNull DiscoveryCredential.CredentialType credentialType,
        String secret,                         // encrypted_value
        @Size(max = 128) String username,
        @Size(max = 64) String scopeCidr,
        @Size(max = 128) String scopeTag,
        Boolean enabled
) {}
