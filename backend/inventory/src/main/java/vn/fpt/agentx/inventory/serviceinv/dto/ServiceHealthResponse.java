package vn.fpt.agentx.inventory.serviceinv.dto;

import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;

import java.util.List;

public record ServiceHealthResponse(
        Long serviceId,
        ServiceInstance.HealthStatus overallStatus,
        Integer linkedCiCount,
        Integer ciDownCount,
        Integer ciDegradedCount,
        Integer ciUnknownCount,
        List<CiHealthSummary> ciHealth
) {
    public record CiHealthSummary(
            Long ciId,
            String ciCode,
            String ciName,
            String status      // UP / DOWN / DEGRADED / UNKNOWN
    ) {}
}
