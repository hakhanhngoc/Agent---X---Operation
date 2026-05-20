package vn.fpt.agentx.common.audit;

import jakarta.persistence.PostPersist;
import jakarta.persistence.PostRemove;
import jakarta.persistence.PostUpdate;
import lombok.extern.slf4j.Slf4j;

/**
 * JPA entity listener wired on auditable entities (Ci, User, Role, etc).
 * Picks up AuditService from Spring context via {@link SpringContextHolder}
 * because JPA listeners are NOT Spring-managed beans.
 *
 * Limitation: PostUpdate does not provide pre-update state. before_value is
 * only populated for DELETE; for UPDATE we record only after_value.
 * For full diff: upgrade to Hibernate Envers in phase 9 hardening.
 */
@Slf4j
public class AuditEntityListener {

    @PostPersist
    public void onCreate(Object entity) {
        emit(AuditAction.CREATE, entity);
    }

    @PostUpdate
    public void onUpdate(Object entity) {
        // Soft delete is also captured here when deleted_at is being set
        if (isSoftDelete(entity)) {
            emit(AuditAction.SOFT_DELETE, entity);
        } else {
            emit(AuditAction.UPDATE, entity);
        }
    }

    @PostRemove
    public void onDelete(Object entity) {
        emit(AuditAction.DELETE, entity);
    }

    private void emit(AuditAction action, Object entity) {
        if (!SpringContextHolder.isReady()) return;
        AuditService svc = SpringContextHolder.getBean(AuditService.class);
        if (svc == null) return;
        try {
            svc.log(action, entity);
        } catch (Exception e) {
            log.warn("Audit emit failed for {} {}: {}", action, entity.getClass().getSimpleName(), e.getMessage());
        }
    }

    private static boolean isSoftDelete(Object entity) {
        try {
            var field = entity.getClass().getDeclaredField("deletedAt");
            field.setAccessible(true);
            return field.get(entity) != null;
        } catch (NoSuchFieldException e) {
            // walk up to superclass
            try {
                var field = entity.getClass().getSuperclass().getDeclaredField("deletedAt");
                field.setAccessible(true);
                return field.get(entity) != null;
            } catch (Exception ex) {
                return false;
            }
        } catch (Exception e) {
            return false;
        }
    }
}
