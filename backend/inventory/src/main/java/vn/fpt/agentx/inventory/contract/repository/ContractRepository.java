package vn.fpt.agentx.inventory.contract.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.contract.entity.Contract;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface ContractRepository extends JpaRepository<Contract, Long>, JpaSpecificationExecutor<Contract> {

    Optional<Contract> findByIdAndDeletedAtIsNull(Long id);

    boolean existsByCodeAndDeletedAtIsNull(String code);

    @Query("""
            SELECT c FROM Contract c
            WHERE c.deletedAt IS NULL
              AND c.status = 'ACTIVE'
              AND c.endDate <= :threshold
            ORDER BY c.endDate ASC
            """)
    List<Contract> findActiveExpiringBefore(@Param("threshold") LocalDate threshold);
}
