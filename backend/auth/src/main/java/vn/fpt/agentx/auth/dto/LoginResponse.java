package vn.fpt.agentx.auth.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.Set;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record LoginResponse(
        Status status,
        String accessToken,
        String refreshToken,
        Instant accessExpiresAt,
        Instant refreshExpiresAt,
        Set<String> roles,
        Set<String> permissions,
        Boolean mustChangePassword,
        String mfaChallengeToken
) {

    public enum Status { AUTHENTICATED, MFA_REQUIRED }

    public static LoginResponse mfaRequired(String challengeToken) {
        return new LoginResponse(
                Status.MFA_REQUIRED,
                null, null, null, null, null, null, null,
                challengeToken
        );
    }

    public static LoginResponse authenticated(TokenPair tokens, Set<String> roles,
                                              Set<String> permissions, boolean mustChangePassword) {
        return new LoginResponse(
                Status.AUTHENTICATED,
                tokens.accessToken(),
                tokens.refreshToken(),
                tokens.accessExpiresAt(),
                tokens.refreshExpiresAt(),
                roles,
                permissions,
                mustChangePassword,
                null
        );
    }
}
