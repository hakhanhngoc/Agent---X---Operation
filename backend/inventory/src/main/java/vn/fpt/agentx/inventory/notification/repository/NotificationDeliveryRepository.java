package vn.fpt.agentx.inventory.notification.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;

import java.time.Instant;
import java.util.List;

@Repository
public interface NotificationDeliveryRepository extends JpaRepository<NotificationDelivery, Long> {

    Page<NotificationDelivery> findByUserIdAndChannelOrderByCreatedAtDesc(
            Long userId, NotificationDelivery.Channel channel, Pageable pageable);

    long countByUserIdAndChannelAndStatusInAndReadAtIsNull(
            Long userId, NotificationDelivery.Channel channel, List<NotificationDelivery.Status> statuses);

    @Query("""
            SELECT d FROM NotificationDelivery d
            WHERE d.status IN ('PENDING','FAILED')
              AND d.channel <> 'INBOX'
              AND (d.nextRetryAt IS NULL OR d.nextRetryAt <= :now)
            ORDER BY d.createdAt ASC
            """)
    List<NotificationDelivery> findRetryable(@Param("now") Instant now, Pageable pageable);

    @Modifying
    @Query("UPDATE NotificationDelivery d SET d.readAt = :now, d.status = 'READ' WHERE d.userId = :userId AND d.channel = 'INBOX' AND d.readAt IS NULL")
    int markAllReadForUser(@Param("userId") Long userId, @Param("now") Instant now);

    @Modifying
    @Query("UPDATE NotificationDelivery d SET d.readAt = :now, d.status = 'READ' WHERE d.id = :id AND d.userId = :userId AND d.readAt IS NULL")
    int markRead(@Param("id") Long id, @Param("userId") Long userId, @Param("now") Instant now);
}
