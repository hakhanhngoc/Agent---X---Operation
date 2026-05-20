package vn.fpt.agentx.inventory.notification.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;

import java.util.List;

@Repository
public interface NotificationEventRepository extends JpaRepository<NotificationEvent, Long> {

    @Query("SELECT e FROM NotificationEvent e WHERE e.status = 'PENDING' ORDER BY e.occurredAt ASC")
    List<NotificationEvent> findPending(Pageable pageable);

    Page<NotificationEvent> findByEntityTypeAndEntityIdOrderByOccurredAtDesc(
            String entityType, String entityId, Pageable pageable);

    @Modifying
    @Query("UPDATE NotificationEvent e SET e.status = :status, e.dispatchedAt = CURRENT_TIMESTAMP, e.errorMessage = :err WHERE e.id = :id")
    int markStatus(@Param("id") Long id, @Param("status") NotificationEvent.Status status, @Param("err") String err);
}
