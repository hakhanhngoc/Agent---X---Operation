package vn.fpt.agentx.inventory.dto.relationship;

public record GraphEdgeDto(
        Long id,
        Long source,
        Long target,
        String relationshipType
) {}
