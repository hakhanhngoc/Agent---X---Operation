package vn.fpt.agentx.inventory.rca.dto;

import vn.fpt.agentx.inventory.rca.entity.RcaRule;

import java.time.Instant;

public record RcaRuleResponse(
        Long id,
        String code,
        String name,
        String description,
        Boolean enabled,
        Integer priority,
        String whenEventType,
        String whenSeverity,
        String whenResourceType,
        String whenTag,
        RcaRule.Strategy thenSuspectStrategy,
        Integer thenWeight,
        Integer thenMaxDepth,
        Long thenRunbookId,
        Instant createdAt,
        Instant updatedAt
) {
    public static RcaRuleResponse from(RcaRule r) {
        return new RcaRuleResponse(
                r.getId(), r.getCode(), r.getName(), r.getDescription(),
                r.getEnabled(), r.getPriority(),
                r.getWhenEventType(), r.getWhenSeverity(),
                r.getWhenResourceType(), r.getWhenTag(),
                r.getThenSuspectStrategy(), r.getThenWeight(),
                r.getThenMaxDepth(), r.getThenRunbookId(),
                r.getCreatedAt(), r.getUpdatedAt());
    }
}
