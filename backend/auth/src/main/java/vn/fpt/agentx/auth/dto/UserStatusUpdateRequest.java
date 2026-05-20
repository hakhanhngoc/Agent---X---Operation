package vn.fpt.agentx.auth.dto;

import jakarta.validation.constraints.NotNull;
import vn.fpt.agentx.auth.entity.UserStatus;

import java.time.Instant;

public record UserStatusUpdateRequest(
        @NotNull UserStatus status,
        Instant lockedUntil
) {}
