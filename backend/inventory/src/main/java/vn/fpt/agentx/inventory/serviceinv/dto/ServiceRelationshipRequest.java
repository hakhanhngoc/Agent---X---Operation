package vn.fpt.agentx.inventory.serviceinv.dto;

import jakarta.validation.constraints.NotNull;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceRelationship;

public record ServiceRelationshipRequest(
        @NotNull Long childId,
        ServiceRelationship.RelationType relationType
) {}
