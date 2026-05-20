package vn.fpt.agentx.inventory.rca.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.rca.entity.Incident;

import java.util.Optional;

@Repository
public interface IncidentRepository extends JpaRepository<Incident, Long>, JpaSpecificationExecutor<Incident> {

    Optional<Incident> findByCode(String code);

    Optional<Incident> findBySourceAndSourceRef(Incident.Source source, String sourceRef);

    /** Year-based sequence to generate INC-YYYY-NNNN. Uses subquery on `code` LIKE pattern. */
    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(code FROM 10) AS INT)), 0) FROM incident WHERE code LIKE :prefix",
           nativeQuery = true)
    Integer maxSequenceForPrefix(@Param("prefix") String prefix);
}
