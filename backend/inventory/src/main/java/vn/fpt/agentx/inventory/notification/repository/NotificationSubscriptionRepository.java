package vn.fpt.agentx.inventory.notification.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationSubscription;

import java.util.List;
import java.util.Optional;

@Repository
public interface NotificationSubscriptionRepository extends JpaRepository<NotificationSubscription, Long> {

    List<NotificationSubscription> findByUserId(Long userId);

    Optional<NotificationSubscription> findByUserIdAndEventTypeAndChannel(
            Long userId, String eventType, NotificationDelivery.Channel channel);

    /**
     * Tìm user nào nên nhận event này trên channel này.
     * Match nếu subscription event_type = '*' hoặc = event đã xảy ra.
     */
    @Query("""
            SELECT s.userId FROM NotificationSubscription s
            WHERE s.channel = :channel
              AND s.enabled = TRUE
              AND (s.eventType = :eventType OR s.eventType = '*')
            """)
    List<Long> findSubscribedUserIds(@Param("eventType") String eventType,
                                     @Param("channel") NotificationDelivery.Channel channel);
}
