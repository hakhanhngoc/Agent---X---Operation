package vn.fpt.agentx.inventory.serviceinv.dto;

import jakarta.validation.constraints.NotNull;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceCiLink;

public record ServiceCiLinkRequest(
        @NotNull Long ciId,
        ServiceCiLink.Role role,
        String notes
) {}
