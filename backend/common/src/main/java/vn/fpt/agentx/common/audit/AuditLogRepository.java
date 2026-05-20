package vn.fpt.agentx.common.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface AuditLogRepository extends JpaRepository<AuditLog, AuditLog.PK> {

    Page<AuditLog> findByEntityTypeAndEntityIdOrderByOccurredAtDesc(
            String entityType, String entityId, Pageable pageable);

    Page<AuditLog> findByUserIdOrderByOccurredAtDesc(Long userId, Pageable pageable);

    @Query("SELECT a FROM AuditLog a WHERE a.occurredAt BETWEEN :from AND :to " +
           "AND (:userId IS NULL OR a.userId = :userId) " +
           "AND (:entityType IS NULL OR a.entityType = :entityType) " +
           "AND (:action IS NULL OR a.action = :action) " +
           "ORDER BY a.occurredAt DESC")
    Page<AuditLog> search(@Param("from") Instant from,
                          @Param("to") Instant to,
                          @Param("userId") Long userId,
                          @Param("entityType") String entityType,
                          @Param("action") String action,
                          Pageable pageable);

    @Query("SELECT DISTINCT a.entityType FROM AuditLog a ORDER BY a.entityType")
    List<String> findDistinctEntityTypes();

    /**
     * Returns the most recent N entries — used by dashboard activity feed.
     */
    List<AuditLog> findTop10ByOrderByOccurredAtDesc();
}
