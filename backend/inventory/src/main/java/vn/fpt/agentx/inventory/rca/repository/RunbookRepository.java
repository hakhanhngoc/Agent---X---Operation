package vn.fpt.agentx.inventory.rca.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.rca.entity.Runbook;

import java.util.List;
import java.util.Optional;

@Repository
public interface RunbookRepository extends JpaRepository<Runbook, Long>, JpaSpecificationExecutor<Runbook> {

    Optional<Runbook> findByIdAndDeletedAtIsNull(Long id);

    Optional<Runbook> findByCodeAndDeletedAtIsNull(String code);

    boolean existsByCodeAndDeletedAtIsNull(String code);

    List<Runbook> findByDeletedAtIsNullOrderByCodeAsc();

    List<Runbook> findByAppliesToResourceTypeAndDeletedAtIsNullOrderByCodeAsc(String resourceType);
}
