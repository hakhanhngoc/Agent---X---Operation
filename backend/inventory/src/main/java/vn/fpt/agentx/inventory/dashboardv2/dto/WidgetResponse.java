package vn.fpt.agentx.inventory.dashboardv2.dto;

import vn.fpt.agentx.inventory.dashboardv2.entity.DashboardWidget;

import java.util.Map;

public record WidgetResponse(
        Long id,
        Long dashboardId,
        DashboardWidget.WidgetType widgetType,
        String title,
        Integer position,
        Integer cols,
        Integer rows,
        Map<String, Object> config
) {
    public static WidgetResponse from(DashboardWidget w) {
        return new WidgetResponse(
                w.getId(), w.getDashboardId(), w.getWidgetType(), w.getTitle(),
                w.getPosition(), w.getCols(), w.getRows(), w.getConfig());
    }
}
