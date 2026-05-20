package vn.fpt.agentx.inventory.itsm.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.itsm.entity.ItsmConfig;

import java.util.List;
import java.util.Optional;

@Repository
public interface ItsmConfigRepository extends JpaRepository<ItsmConfig, Long> {

    Optional<ItsmConfig> findByIdAndDeletedAtIsNull(Long id);

    List<ItsmConfig> findByDeletedAtIsNullOrderByCreatedAtDesc();

    List<ItsmConfig> findByEnabledTrueAndDeletedAtIsNull();

    Optional<ItsmConfig> findByCodeAndDeletedAtIsNull(String code);

    boolean existsByCodeAndDeletedAtIsNull(String code);
}
