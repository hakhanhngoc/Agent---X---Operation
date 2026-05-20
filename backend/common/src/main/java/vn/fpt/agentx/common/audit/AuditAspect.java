package vn.fpt.agentx.common.audit;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.expression.EvaluationContext;
import org.springframework.expression.Expression;
import org.springframework.expression.spel.standard.SpelExpressionParser;
import org.springframework.expression.spel.support.StandardEvaluationContext;
import org.springframework.stereotype.Component;

import java.lang.reflect.Method;

@Aspect
@Component
@RequiredArgsConstructor
@Slf4j
public class AuditAspect {

    private final AuditService auditService;
    private final SpelExpressionParser parser = new SpelExpressionParser();

    @Around("@annotation(audited)")
    public Object around(ProceedingJoinPoint pjp, Audited audited) throws Throwable {
        Object result = pjp.proceed();
        try {
            String entityId = resolveEntityId(pjp, audited, result);
            String entityType = audited.entityType().isBlank() ? null : audited.entityType();
            auditService.log(audited.action(), entityType, entityId, null, result);
        } catch (Exception e) {
            log.warn("AuditAspect failed to emit for {}: {}", audited.action(), e.getMessage());
        }
        return result;
    }

    private String resolveEntityId(ProceedingJoinPoint pjp, Audited audited, Object result) {
        if (audited.entityId() == null || audited.entityId().isBlank()) return null;
        try {
            MethodSignature sig = (MethodSignature) pjp.getSignature();
            Method method = sig.getMethod();
            String[] paramNames = sig.getParameterNames();
            Object[] args = pjp.getArgs();

            EvaluationContext ctx = new StandardEvaluationContext();
            if (paramNames != null) {
                for (int i = 0; i < paramNames.length; i++) {
                    ctx.setVariable(paramNames[i], args[i]);
                }
            }
            ctx.setVariable("result", result);

            Expression expr = parser.parseExpression(audited.entityId());
            Object v = expr.getValue(ctx);
            return v == null ? null : v.toString();
        } catch (Exception e) {
            log.debug("SpEL resolution failed for {}: {}", audited.entityId(), e.getMessage());
            return null;
        }
    }
}
