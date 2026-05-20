package vn.fpt.agentx.inventory.discovery.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryFinding;

import java.util.List;

@Repository
public interface DiscoveryFindingRepository extends JpaRepository<DiscoveryFinding, Long> {

    List<DiscoveryFinding> findBySessionIdOrderByIdAsc(Long sessionId);

    List<DiscoveryFinding> findBySessionIdAndMatchStatusOrderByIdAsc(
            Long sessionId, DiscoveryFinding.MatchStatus status);
}
