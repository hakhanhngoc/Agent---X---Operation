package vn.fpt.agentx.inventory.serviceinv.dto;

import vn.fpt.agentx.inventory.serviceinv.entity.ServiceCiLink;

import java.time.Instant;

public record ServiceCiLinkResponse(
        Long id,
        Long serviceId,
        Long ciId,
        String ciCode,
        String ciName,
        String ciResourceType,
        ServiceCiLink.Role role,
        String notes,
        Instant createdAt
) {}
