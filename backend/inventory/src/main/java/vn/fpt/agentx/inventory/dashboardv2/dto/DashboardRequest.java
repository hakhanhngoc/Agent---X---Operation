package vn.fpt.agentx.inventory.dashboardv2.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public record DashboardRequest(
        @NotBlank @Size(max = 64) String code,
        @NotBlank @Size(max = 255) String name,
        String description,
        Boolean shared,
        Integer sortOrder,
        List<WidgetRequest> widgets
) {}
