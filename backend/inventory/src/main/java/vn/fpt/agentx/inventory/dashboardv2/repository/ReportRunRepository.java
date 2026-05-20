package vn.fpt.agentx.inventory.dashboardv2.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.dashboardv2.entity.ReportRun;

@Repository
public interface ReportRunRepository extends JpaRepository<ReportRun, Long> {

    Page<ReportRun> findAllByOrderByCreatedAtDesc(Pageable pageable);

    Page<ReportRun> findByTriggeredByOrderByCreatedAtDesc(Long userId, Pageable pageable);
}
