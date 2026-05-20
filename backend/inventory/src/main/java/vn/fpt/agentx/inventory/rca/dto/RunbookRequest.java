package vn.fpt.agentx.inventory.rca.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public record RunbookRequest(
        @NotBlank @Size(max = 64) String code,
        @NotBlank @Size(max = 512) String title,
        @NotBlank String body,
        List<String> tags,
        @Size(max = 32) String appliesToResourceType
) {}
