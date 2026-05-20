package vn.fpt.agentx.inventory.dto.relationship;

public record GraphNodeDto(
        Long id,
        String code,
        String name,
        String resourceType,
        String status,
        String environment,
        int depth
) {}
