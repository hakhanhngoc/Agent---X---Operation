package vn.fpt.agentx.inventory.dto.relationship;

import java.util.List;

public record GraphResponse(
        Long rootId,
        int depth,
        String direction,
        List<GraphNodeDto> nodes,
        List<GraphEdgeDto> edges
) {}
