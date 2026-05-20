package vn.fpt.agentx.inventory.discovery.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.discovery.entity.DiscoverySession;

@Repository
public interface DiscoverySessionRepository extends JpaRepository<DiscoverySession, Long> {

    Page<DiscoverySession> findAllByOrderByCreatedAtDesc(Pageable pageable);
}
