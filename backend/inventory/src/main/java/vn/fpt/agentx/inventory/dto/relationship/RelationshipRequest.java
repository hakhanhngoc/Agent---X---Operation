package vn.fpt.agentx.inventory.dto.relationship;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record RelationshipRequest(
        @NotNull Long sourceCiId,
        @NotNull Long targetCiId,
        @NotBlank @Pattern(regexp = "RUNS_ON|CONNECTS_TO|DEPENDS_ON|HOSTS|USES") String relationshipType,
        String description
) {}
