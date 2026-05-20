package vn.fpt.agentx.inventory.lifecycle.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.entity.CiStatus;

public record LifecycleTransitionRequest(
        @NotNull CiStatus toStatus,
        @Size(max = 4000) String reason,
        Boolean force
) {}
