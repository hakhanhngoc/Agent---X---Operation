package vn.fpt.agentx.common.audit;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Mark a service method so {@link AuditAspect} emits an audit_log entry after success.
 * Used for non-entity actions (IMPORT, EXPORT, etc.) where entity-listener won't fire.
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface Audited {

    AuditAction action();

    /** Static entity type label */
    String entityType() default "";

    /**
     * SpEL expression resolving entity id from method arguments or result.
     * Examples: "#id", "#req.code", "#result.id".
     * Empty → no entity id.
     */
    String entityId() default "";
}
