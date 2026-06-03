package vn.fpt.agentx.inventory.serviceinv.dto;

import jakarta.validation.constraints.NotNull;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;

public record ServiceTransitionRequest(
        @NotNull ServiceInstance.State toState,
        String reason,
        Boolean force
) {}
