package vn.fpt.agentx.inventory.dto.relationship;

import vn.fpt.agentx.inventory.entity.CiRelationship;

import java.time.Instant;

public record RelationshipResponse(
        Long id,
        Long sourceCiId,
        Long targetCiId,
        String relationshipType,
        String description,
        Instant createdAt,
        Long createdBy
) {
    public static RelationshipResponse from(CiRelationship r) {
        return new RelationshipResponse(
                r.getId(), r.getSourceCiId(), r.getTargetCiId(),
                r.getRelationshipType(), r.getDescription(),
                r.getCreatedAt(), r.getCreatedBy()
        );
    }
}
