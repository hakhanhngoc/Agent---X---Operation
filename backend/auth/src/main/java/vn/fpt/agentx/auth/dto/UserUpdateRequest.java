package vn.fpt.agentx.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record UserUpdateRequest(
        @Email @Size(max = 255) String email,
        @Size(max = 255) String fullName,
        Set<String> roleCodes,
        @Pattern(regexp = "vi|en") String languagePref
) {}
