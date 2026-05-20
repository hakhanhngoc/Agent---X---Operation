package vn.fpt.agentx.inventory.dashboardv2.dto;

import vn.fpt.agentx.inventory.dashboardv2.entity.CustomDashboard;

import java.time.Instant;
import java.util.List;

public record DashboardResponse(
        Long id,
        String code,
        String name,
        String description,
        Boolean isSystem,
        Boolean isShared,
        Long ownerId,
        Integer sortOrder,
        Instant createdAt,
        Instant updatedAt,
        List<WidgetResponse> widgets
) {
    public static DashboardResponse from(CustomDashboard d, List<WidgetResponse> widgets) {
        return new DashboardResponse(
                d.getId(), d.getCode(), d.getName(), d.getDescription(),
                d.getIsSystem(), d.getOwnerId() == null,
                d.getOwnerId(), d.getSortOrder(),
                d.getCreatedAt(), d.getUpdatedAt(), widgets);
    }

    public static DashboardResponse summary(CustomDashboard d) {
        return new DashboardResponse(
                d.getId(), d.getCode(), d.getName(), d.getDescription(),
                d.getIsSystem(), d.getOwnerId() == null,
                d.getOwnerId(), d.getSortOrder(),
                d.getCreatedAt(), d.getUpdatedAt(), List.of());
    }
}
