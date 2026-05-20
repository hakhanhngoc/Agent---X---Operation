package vn.fpt.agentx.inventory.rca.dto;

import java.util.List;

public record IncidentDetailResponse(
        IncidentResponse incident,
        List<IncidentSuspectResponse> suspects,
        List<IncidentEventResponse> timeline
) {}
