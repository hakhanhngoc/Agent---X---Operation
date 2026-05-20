package vn.fpt.agentx.inventory.dashboardv2.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.dashboardv2.entity.DashboardWidget;

import java.util.Map;

public record WidgetRequest(
        Long id,
        @NotNull DashboardWidget.WidgetType widgetType,
        @NotBlank @Size(max = 255) String title,
        Integer position,
        @Min(1) @Max(12) Integer cols,
        @Min(1) @Max(12) Integer rows,
        Map<String, Object> config
) {}
