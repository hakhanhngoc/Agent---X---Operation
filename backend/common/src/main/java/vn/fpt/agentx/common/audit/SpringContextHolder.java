package vn.fpt.agentx.common.audit;

import org.springframework.context.ApplicationContext;
import org.springframework.context.ApplicationContextAware;
import org.springframework.stereotype.Component;

/**
 * Allows JPA EntityListener (not managed by Spring) to access Spring beans.
 * Used by AuditEntityListener to obtain AuditService.
 */
@Component
public class SpringContextHolder implements ApplicationContextAware {

    private static ApplicationContext context;

    @Override
    public void setApplicationContext(ApplicationContext applicationContext) {
        SpringContextHolder.context = applicationContext;
    }

    public static <T> T getBean(Class<T> beanClass) {
        if (context == null) return null;
        try {
            return context.getBean(beanClass);
        } catch (Exception e) {
            return null;
        }
    }

    public static boolean isReady() {
        return context != null;
    }
}
