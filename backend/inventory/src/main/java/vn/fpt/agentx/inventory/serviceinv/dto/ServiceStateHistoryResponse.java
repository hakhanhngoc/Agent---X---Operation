package vn.fpt.agentx.inventory.serviceinv.dto;

import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceStateHistory;

import java.time.Instant;

public record ServiceStateHistoryResponse(
        Long id,
        Long serviceId,
        ServiceInstance.State fromState,
        ServiceInstance.State toState,
        String reason,
        Instant occurredAt,
        Long occurredBy,
        Boolean forced
) {
    public static ServiceStateHistoryResponse from(ServiceStateHistory h) {
        return new ServiceStateHistoryResponse(
                h.getId(), h.getServiceId(), h.getFromState(), h.getToState(),
                h.getReason(), h.getOccurredAt(), h.getOccurredBy(), h.getForced()
        );
    }
}
