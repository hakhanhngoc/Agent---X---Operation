package vn.fpt.agentx.inventory.serviceinv.dto;

import vn.fpt.agentx.inventory.serviceinv.entity.ServiceSlaHistory;

import java.math.BigDecimal;
import java.time.Instant;

public record ServiceSlaHistoryResponse(
        Long id,
        Long serviceId,
        Instant periodStart,
        Instant periodEnd,
        Long uptimeSeconds,
        Long downtimeSeconds,
        BigDecimal slaActualPct,
        BigDecimal slaTargetPct,
        Boolean breached,
        String notes
) {
    public static ServiceSlaHistoryResponse from(ServiceSlaHistory h) {
        return new ServiceSlaHistoryResponse(
                h.getId(), h.getServiceId(), h.getPeriodStart(), h.getPeriodEnd(),
                h.getUptimeSeconds(), h.getDowntimeSeconds(),
                h.getSlaActualPct(), h.getSlaTargetPct(),
                h.getBreached(), h.getNotes()
        );
    }
}
