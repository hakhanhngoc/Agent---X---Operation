package vn.fpt.agentx.inventory.discovery.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.discovery.entity.DiscoverySession;

public record SessionRequest(
        @NotBlank @Size(max = 255) String name,
        @NotNull DiscoverySession.ProbeType probeType,
        String targetScope,
        Long credentialId,
        Object input
) {}
