package vn.fpt.agentx.auth.dto;

import vn.fpt.agentx.auth.entity.Role;
import vn.fpt.agentx.auth.entity.User;
import vn.fpt.agentx.auth.entity.UserStatus;

import java.time.Instant;
import java.util.Set;
import java.util.stream.Collectors;

public record UserResponse(
        Long id,
        String username,
        String email,
        String fullName,
        UserStatus status,
        boolean mfaEnabled,
        String languagePref,
        Set<String> roles,
        Instant lastLoginAt,
        Instant createdAt,
        Instant updatedAt
) {
    public static UserResponse from(User u) {
        Set<String> roles = u.getRoles().stream().map(Role::getCode).collect(Collectors.toSet());
        return new UserResponse(
                u.getId(),
                u.getUsername(),
                u.getEmail(),
                u.getFullName(),
                u.getStatus(),
                u.isMfaEnabled(),
                u.getLanguagePref(),
                roles,
                u.getLastLoginAt(),
                u.getCreatedAt(),
                u.getUpdatedAt()
        );
    }
}
