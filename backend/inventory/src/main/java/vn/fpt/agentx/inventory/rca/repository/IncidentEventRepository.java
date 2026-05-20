package vn.fpt.agentx.inventory.rca.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.rca.entity.IncidentEvent;

import java.util.List;

@Repository
public interface IncidentEventRepository extends JpaRepository<IncidentEvent, Long> {

    List<IncidentEvent> findByIncidentIdOrderByOccurredAtAsc(Long incidentId);
}
