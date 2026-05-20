package vn.fpt.agentx.inventory.rca.dto;

import vn.fpt.agentx.inventory.rca.entity.Incident;

import java.util.List;

public record IncidentSearchFilter(
        String q,
        List<Incident.Status> statuses,
        List<Incident.Severity> severities,
        List<Incident.Source> sources,
        Long ciId
) {}
