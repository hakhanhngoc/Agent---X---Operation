package vn.fpt.agentx.inventory.rca.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.rca.entity.Incident;

public record IncidentRequest(
        @NotBlank @Size(max = 512) String title,
        String description,
        @NotNull Incident.Severity severity,
        Long ciId,
        Incident.Source source,
        @Size(max = 255) String sourceRef
) {}
