package vn.fpt.agentx.auth.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.entity.SecurityEvent;
import vn.fpt.agentx.auth.repository.SecurityEventRepository;
import vn.fpt.agentx.common.context.RequestContext;
import vn.fpt.agentx.auth.security.SecurityUtils;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

/**
 * Log security event (không phải auth audit) — config change, permission change,
 * sensitive endpoint access, integrity check fail, etc.
 *
 * Auth events (login success/fail/MFA) vẫn dùng `auth_audit_log`. Phase 9 phân biệt
 * 2 stream để pen-test report dễ phân loại.
 */
@Service
@Slf4j
public class SecurityEventService {

    private final SecurityEventRepository repo;
    private final SecurityEventService self;

    public SecurityEventService(SecurityEventRepository repo,
                                @Lazy @Autowired SecurityEventService self) {
        this.repo = repo;
        // Self-injection for @Async proxy invocation (calling `this.logAsync` would
        // bypass the proxy and run synchronously on the caller thread).
        this.self = self;
    }

    @Transactional(readOnly = true)
    public Page<SecurityEvent> list(Pageable pageable) {
        return repo.findAllByOrderByOccurredAtDesc(pageable);
    }

    /**
     * Snapshot caller context (MDC + SecurityContext) BEFORE async dispatch — @Async
     * threads do not inherit MDC or SecurityContextHolder by default.
     */
    public void log(String eventType, SecurityEvent.Severity severity,
                    String targetEntity, String targetId, Map<String, Object> details) {
        Long userId = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        String username = SecurityUtils.currentUserOpt().map(u -> u.getUsername()).orElse(null);
        String clientIp = org.slf4j.MDC.get(RequestContext.CLIENT_IP_KEY);
        Map<String, Object> detailsCopy = details == null ? null : new HashMap<>(details);
        self.logAsync(eventType, severity, targetEntity, targetId, detailsCopy, userId, username, clientIp);
    }

    @Async
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logAsync(String eventType, SecurityEvent.Severity severity,
                         String targetEntity, String targetId, Map<String, Object> details,
                         Long userId, String username, String clientIp) {
        try {
            SecurityEvent e = new SecurityEvent();
            e.setEventType(eventType);
            e.setSeverity(severity == null ? SecurityEvent.Severity.INFO : severity);
            e.setUserId(userId);
            e.setUsername(username);
            e.setClientIp(clientIp);
            e.setTargetEntity(targetEntity);
            e.setTargetId(targetId);
            if (details != null) e.setDetails(details);
            e.setOccurredAt(Instant.now());
            repo.save(e);
        } catch (Exception ex) {
            // Không để mất security event mà không có log — phục vụ pen-test review.
            log.error("Failed to persist security event type={} target={}:{} — {}",
                    eventType, targetEntity, targetId, ex.getMessage(), ex);
        }
    }
}
