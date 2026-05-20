package vn.fpt.agentx.inventory.lifecycle.dto;

import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.lifecycle.entity.CiLifecycleEvent;

import java.time.Instant;
import java.util.Map;

public record LifecycleEventResponse(
        Long id,
        Long ciId,
        CiStatus fromStatus,
        CiStatus toStatus,
        String reason,
        Instant occurredAt,
        Long occurredBy,
        Map<String, Object> metadata
) {
    public static LifecycleEventResponse from(CiLifecycleEvent e) {
        return new LifecycleEventResponse(
                e.getId(), e.getCiId(), e.getFromStatus(), e.getToStatus(),
                e.getReason(), e.getOccurredAt(), e.getOccurredBy(), e.getMetadata());
    }
}
