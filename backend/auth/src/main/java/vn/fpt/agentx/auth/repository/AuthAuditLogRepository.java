package vn.fpt.agentx.auth.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.auth.entity.AuthAuditLog;
import vn.fpt.agentx.auth.entity.AuthEventType;

@Repository
public interface AuthAuditLogRepository extends JpaRepository<AuthAuditLog, Long> {

    Page<AuthAuditLog> findByUserIdOrderByOccurredAtDesc(Long userId, Pageable pageable);

    Page<AuthAuditLog> findByUserIdAndEventTypeOrderByOccurredAtDesc(Long userId, AuthEventType type, Pageable pageable);
}
