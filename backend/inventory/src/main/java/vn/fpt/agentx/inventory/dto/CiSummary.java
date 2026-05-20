package vn.fpt.agentx.inventory.dto;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.time.Instant;
import java.util.Set;
import java.util.stream.Collectors;

public record CiSummary(
        Long id,
        String code,
        String name,
        String resourceType,
        CiStatus status,
        Environment environment,
        BusinessCriticality businessCriticality,
        Long technicalOwnerId,
        Long businessOwnerId,
        Set<String> tags,
        Instant updatedAt
) {
    public static CiSummary from(Ci ci) {
        return new CiSummary(
                ci.getId(),
                ci.getCode(),
                ci.getName(),
                ci.getResourceType(),
                ci.getStatus(),
                ci.getEnvironment(),
                ci.getBusinessCriticality(),
                ci.getTechnicalOwnerId(),
                ci.getBusinessOwnerId(),
                ci.getTags().stream().map(Tag::getName).collect(Collectors.toSet()),
                ci.getUpdatedAt()
        );
    }
}
