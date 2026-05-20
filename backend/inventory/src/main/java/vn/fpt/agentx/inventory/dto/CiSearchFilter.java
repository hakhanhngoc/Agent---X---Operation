package vn.fpt.agentx.inventory.dto;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;

import java.util.Set;

public record CiSearchFilter(
        String q,
        Set<CiStatus> statuses,
        Set<Environment> environments,
        Set<BusinessCriticality> criticality,
        Long ownerId,
        Set<String> tags
) {}
