package vn.fpt.agentx.inventory.itsm.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateTicketRequest(
        @NotNull Long configId,
        Long ciId,                                       // null = ticket general không gắn CI
        @NotBlank @Size(max = 500) String summary,
        @Size(max = 10000) String description,
        @Size(max = 64) String issueType,
        @Size(max = 32) String priority,
        @Size(max = 255) String assignee
) {}
