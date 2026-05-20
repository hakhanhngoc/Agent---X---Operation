package vn.fpt.agentx.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AdminResetPasswordRequest(
        @NotBlank @Size(min = 10, max = 128) String newPassword,
        Boolean forcePasswordChange
) {
    @Override
    public Boolean forcePasswordChange() {
        return forcePasswordChange == null || forcePasswordChange;
    }
}
