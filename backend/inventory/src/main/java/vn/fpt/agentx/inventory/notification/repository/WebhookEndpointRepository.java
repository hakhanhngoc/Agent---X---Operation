package vn.fpt.agentx.inventory.notification.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.notification.entity.WebhookEndpoint;

import java.util.List;
import java.util.Optional;

@Repository
public interface WebhookEndpointRepository extends JpaRepository<WebhookEndpoint, Long> {

    List<WebhookEndpoint> findByEnabledTrueAndDeletedAtIsNull();

    Optional<WebhookEndpoint> findByIdAndDeletedAtIsNull(Long id);

    List<WebhookEndpoint> findByDeletedAtIsNullOrderByCreatedAtDesc();
}
