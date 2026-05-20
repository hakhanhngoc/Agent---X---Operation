package vn.fpt.agentx.inventory.itsm.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record LinkTicketRequest(
        @NotNull Long configId,
        Long ciId,
        @NotBlank @Size(max = 64) String externalId
) {}
