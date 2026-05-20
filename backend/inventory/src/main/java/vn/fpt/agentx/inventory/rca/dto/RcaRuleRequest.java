package vn.fpt.agentx.inventory.rca.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.rca.entity.RcaRule;

public record RcaRuleRequest(
        @NotBlank @Size(max = 64) String code,
        @NotBlank @Size(max = 255) String name,
        String description,
        Boolean enabled,
        @Min(0) @Max(1000) Integer priority,
        @Size(max = 64) String whenEventType,
        @Size(max = 16) String whenSeverity,
        @Size(max = 32) String whenResourceType,
        @Size(max = 128) String whenTag,
        @NotNull RcaRule.Strategy thenSuspectStrategy,
        @Min(1) @Max(1000) Integer thenWeight,
        @Min(1) @Max(10) Integer thenMaxDepth,
        Long thenRunbookId
) {}
