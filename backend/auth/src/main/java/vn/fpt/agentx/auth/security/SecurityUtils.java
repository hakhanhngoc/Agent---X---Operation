package vn.fpt.agentx.auth.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import vn.fpt.agentx.common.exception.UnauthorizedException;

import java.util.Optional;

public final class SecurityUtils {

    private SecurityUtils() {}

    public static Optional<AppUserDetails> currentUserOpt() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) return Optional.empty();
        if (auth.getPrincipal() instanceof AppUserDetails u) return Optional.of(u);
        return Optional.empty();
    }

    public static AppUserDetails currentUser() {
        return currentUserOpt().orElseThrow(
                () -> new UnauthorizedException("auth.error.token_expired"));
    }

    public static Long currentUserId() {
        return currentUser().getUserId();
    }

    public static boolean hasRole(String role) {
        return currentUserOpt().map(u -> u.getRoles().contains(role)).orElse(false);
    }

    public static boolean hasPermission(String permission) {
        return currentUserOpt().map(u -> u.getPermissions().contains(permission)).orElse(false);
    }
}
