package vn.fpt.agentx.inventory.rca.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.rca.entity.Incident;

public record IncidentStatusChangeRequest(
        @NotNull Incident.Status status,
        @Size(max = 4000) String message
) {}
