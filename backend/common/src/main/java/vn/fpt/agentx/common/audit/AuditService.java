package vn.fpt.agentx.common.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import vn.fpt.agentx.common.context.RequestContext;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuditService {

    /**
     * Fields excluded from audit snapshot — sensitive or noisy.
     */
    private static final Set<String> EXCLUDED_FIELDS = Set.of(
            "passwordHash", "mfaSecretEncrypted", "version", "tokenHash"
    );

    private final AuditLogRepository repository;
    private final ObjectMapper objectMapper;

    @Autowired(required = false)
    private CurrentUserResolver currentUserResolver;

    /**
     * Persist audit entry in a separate transaction so it survives rollback of caller.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void log(AuditAction action, String entityType, String entityId,
                    Object beforeValue, Object afterValue) {
        try {
            AuditContext ctx = currentContext();
            AuditLog entry = AuditLog.builder()
                    .occurredAt(Instant.now())
                    .userId(ctx.userId())
                    .username(ctx.username())
                    .action(action.name())
                    .entityType(entityType)
                    .entityId(entityId)
                    .beforeValue(serialize(beforeValue))
                    .afterValue(serialize(afterValue))
                    .ipAddress(ctx.ipAddress())
                    .userAgent(ctx.userAgent())
                    .requestId(RequestContext.getRequestId())
                    .build();
            repository.save(entry);
        } catch (Exception e) {
            log.warn("Failed to persist audit log [{} {} {}]: {}", action, entityType, entityId, e.getMessage());
        }
    }

    public void log(AuditAction action, Object entity) {
        if (entity == null) return;
        if (entity instanceof Auditable a) {
            Object snapshot = action == AuditAction.DELETE ? null : entity;
            Object before = action == AuditAction.DELETE ? entity : null;
            log(action, a.auditEntityType(), a.auditEntityId(), before, snapshot);
        } else {
            String type = entity.getClass().getSimpleName();
            String id = readId(entity);
            log(action, type, id, action == AuditAction.DELETE ? entity : null,
                    action == AuditAction.DELETE ? null : entity);
        }
    }

    private Map<String, Object> serialize(Object value) {
        if (value == null) return null;
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> map = objectMapper.convertValue(value, Map.class);
            EXCLUDED_FIELDS.forEach(map::remove);
            return map;
        } catch (Exception e) {
            log.warn("Audit serialization failed for {}: {}", value.getClass().getSimpleName(), e.getMessage());
            return null;
        }
    }

    private String readId(Object entity) {
        try {
            var idField = entity.getClass().getDeclaredField("id");
            idField.setAccessible(true);
            Object v = idField.get(entity);
            return v == null ? null : v.toString();
        } catch (Exception e) {
            return null;
        }
    }

    private AuditContext currentContext() {
        Long userId = null;
        String username = null;
        if (currentUserResolver != null) {
            userId = currentUserResolver.currentUserId();
            username = currentUserResolver.currentUsername();
        } else {
            // Fallback to SecurityContext
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.isAuthenticated() && auth.getPrincipal() != null) {
                username = auth.getName();
            }
        }

        String ip = null;
        String userAgent = null;
        try {
            ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            if (attrs != null) {
                HttpServletRequest req = attrs.getRequest();
                String forwarded = req.getHeader("X-Forwarded-For");
                ip = forwarded != null && !forwarded.isBlank() ? forwarded.split(",")[0].trim() : req.getRemoteAddr();
                userAgent = req.getHeader("User-Agent");
                if (userAgent != null && userAgent.length() > 512) userAgent = userAgent.substring(0, 512);
            }
        } catch (Exception ignore) { }

        return new AuditContext(userId, username, ip, userAgent);
    }

    private record AuditContext(Long userId, String username, String ipAddress, String userAgent) {}

    /**
     * Allow auth module (which knows AppUserDetails) to plug in user resolution
     * without creating a circular dep on common. Auth module provides a bean
     * implementing CurrentUserResolver.
     */
    public interface CurrentUserResolver {
        Long currentUserId();
        String currentUsername();
    }
}
