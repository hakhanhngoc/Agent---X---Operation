package vn.fpt.agentx.inventory.rca.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.rca.entity.IncidentSuspect;

import java.util.List;

@Repository
public interface IncidentSuspectRepository extends JpaRepository<IncidentSuspect, Long> {

    List<IncidentSuspect> findByIncidentIdOrderByScoreDesc(Long incidentId);

    void deleteByIncidentId(Long incidentId);
}
