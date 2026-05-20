package vn.fpt.agentx.inventory.dashboardv2.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.dashboardv2.entity.DashboardWidget;

import java.util.List;

@Repository
public interface DashboardWidgetRepository extends JpaRepository<DashboardWidget, Long> {

    List<DashboardWidget> findByDashboardIdOrderByPositionAsc(Long dashboardId);

    void deleteByDashboardId(Long dashboardId);
}
