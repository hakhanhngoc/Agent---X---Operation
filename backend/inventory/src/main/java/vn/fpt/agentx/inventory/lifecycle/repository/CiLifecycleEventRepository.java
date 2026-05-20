package vn.fpt.agentx.inventory.lifecycle.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.lifecycle.entity.CiLifecycleEvent;

import java.util.List;

@Repository
public interface CiLifecycleEventRepository extends JpaRepository<CiLifecycleEvent, Long> {

    List<CiLifecycleEvent> findByCiIdOrderByOccurredAtDesc(Long ciId);

    Page<CiLifecycleEvent> findByCiIdOrderByOccurredAtDesc(Long ciId, Pageable pageable);
}
