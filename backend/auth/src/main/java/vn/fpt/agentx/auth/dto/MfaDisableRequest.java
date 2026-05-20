package vn.fpt.agentx.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record MfaDisableRequest(
        @NotBlank String password,
        @NotBlank @Pattern(regexp = "\\d{6}") String otpCode
) {}
