package vn.fpt.agentx.inventory.monitoring.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.monitoring.entity.CiHealthSnapshot;

import java.util.List;
import java.util.Optional;

@Repository
public interface CiHealthSnapshotRepository extends JpaRepository<CiHealthSnapshot, Long> {

    Optional<CiHealthSnapshot> findByCiIdAndSourceId(Long ciId, Long sourceId);

    List<CiHealthSnapshot> findByCiId(Long ciId);

    List<CiHealthSnapshot> findByStatusOrderByLastChangedAtDesc(CiHealthSnapshot.Status status);
}
