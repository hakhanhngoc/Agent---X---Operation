package vn.fpt.agentx.inventory.rca.dto;

import vn.fpt.agentx.inventory.rca.entity.Runbook;

import java.time.Instant;
import java.util.List;

public record RunbookResponse(
        Long id,
        String code,
        String title,
        String body,
        List<String> tags,
        String appliesToResourceType,
        Instant createdAt,
        Instant updatedAt
) {
    public static RunbookResponse from(Runbook r) {
        return new RunbookResponse(
                r.getId(), r.getCode(), r.getTitle(), r.getBody(),
                r.getTags() == null ? List.of() : r.getTags(),
                r.getAppliesToResourceType(), r.getCreatedAt(), r.getUpdatedAt());
    }

    public static RunbookResponse summary(Runbook r) {
        return new RunbookResponse(
                r.getId(), r.getCode(), r.getTitle(), null,
                r.getTags() == null ? List.of() : r.getTags(),
                r.getAppliesToResourceType(), r.getCreatedAt(), r.getUpdatedAt());
    }
}
