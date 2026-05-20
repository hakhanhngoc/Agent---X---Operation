package vn.fpt.agentx.inventory.monitoring.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;

import java.util.List;
import java.util.Optional;

@Repository
public interface MonitoringSourceRepository extends JpaRepository<MonitoringSourceEntity, Long> {

    Optional<MonitoringSourceEntity> findByIdAndDeletedAtIsNull(Long id);

    List<MonitoringSourceEntity> findByEnabledTrueAndDeletedAtIsNull();

    List<MonitoringSourceEntity> findByDeletedAtIsNullOrderByCreatedAtDesc();

    boolean existsByCodeAndDeletedAtIsNull(String code);
}
