package vn.fpt.agentx.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record UserCreateRequest(
        @NotBlank @Size(min = 3, max = 64) @Pattern(regexp = "^[a-zA-Z0-9._-]+$") String username,
        @NotBlank @Email @Size(max = 255) String email,
        @Size(max = 255) String fullName,
        @NotBlank @Size(min = 10, max = 128) String password,
        Set<String> roleCodes,
        @Pattern(regexp = "vi|en") String languagePref,
        Boolean forcePasswordChange
) {
    @Override
    public Boolean forcePasswordChange() {
        return forcePasswordChange == null || forcePasswordChange;
    }
}
