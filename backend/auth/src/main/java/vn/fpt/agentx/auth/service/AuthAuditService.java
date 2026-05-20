package vn.fpt.agentx.auth.service;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.entity.AuthAuditLog;
import vn.fpt.agentx.auth.entity.AuthEventType;
import vn.fpt.agentx.auth.repository.AuthAuditLogRepository;

@Service
@RequiredArgsConstructor
public class AuthAuditService {

    private final AuthAuditLogRepository repo;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void log(AuthEventType type, Long userId, String usernameAttempted,
                    String failureReason, HttpServletRequest request) {
        AuthAuditLog entry = AuthAuditLog.builder()
                .eventType(type)
                .userId(userId)
                .usernameAttempted(usernameAttempted)
                .failureReason(failureReason)
                .ipAddress(request == null ? null : extractIp(request))
                .userAgent(request == null ? null : truncate(request.getHeader("User-Agent"), 512))
                .build();
        repo.save(entry);
    }

    private static String extractIp(HttpServletRequest req) {
        String forwarded = req.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return req.getRemoteAddr();
    }

    private static String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max);
    }
}
