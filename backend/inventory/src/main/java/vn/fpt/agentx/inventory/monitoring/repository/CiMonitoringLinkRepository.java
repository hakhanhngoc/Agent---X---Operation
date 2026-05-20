package vn.fpt.agentx.inventory.monitoring.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.monitoring.entity.CiMonitoringLink;

import java.util.List;
import java.util.Optional;

@Repository
public interface CiMonitoringLinkRepository extends JpaRepository<CiMonitoringLink, Long> {

    List<CiMonitoringLink> findByCiIdAndEnabledTrue(Long ciId);

    List<CiMonitoringLink> findBySourceIdAndEnabledTrue(Long sourceId);

    Optional<CiMonitoringLink> findByCiIdAndSourceIdAndExternalRef(Long ciId, Long sourceId, String externalRef);

    void deleteByCiIdAndSourceIdAndExternalRef(Long ciId, Long sourceId, String externalRef);
}
