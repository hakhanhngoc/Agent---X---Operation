package vn.fpt.agentx.auth.audit;

import org.springframework.stereotype.Component;
import vn.fpt.agentx.auth.security.AppUserDetails;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.audit.AuditService;

import java.util.Optional;

/**
 * Bridges AuditService to AppUserDetails. Lives in auth module so common doesn't
 * have a circular dependency on auth.
 */
@Component
public class AuthUserResolver implements AuditService.CurrentUserResolver {

    @Override
    public Long currentUserId() {
        return SecurityUtils.currentUserOpt().map(AppUserDetails::getUserId).orElse(null);
    }

    @Override
    public String currentUsername() {
        return SecurityUtils.currentUserOpt().map(AppUserDetails::getUsername).orElse(null);
    }
}
