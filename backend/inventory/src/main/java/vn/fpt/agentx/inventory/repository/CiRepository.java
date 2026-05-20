package vn.fpt.agentx.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.Ci;

import java.util.List;
import java.util.Optional;

@Repository
public interface CiRepository extends JpaRepository<Ci, Long>, JpaSpecificationExecutor<Ci> {

    Optional<Ci> findByIdAndDeletedAtIsNull(Long id);

    boolean existsByCodeAndDeletedAtIsNull(String code);

    Optional<Ci> findByCodeAndDeletedAtIsNull(String code);

    /**
     * Aggregate count grouped by resource_type (server / database / application) for dashboard cards.
     * Excludes soft-deleted rows. Returns rows of [resourceType, count].
     */
    @Query(value = "SELECT resource_type, COUNT(*) FROM ci WHERE deleted_at IS NULL GROUP BY resource_type",
           nativeQuery = true)
    List<Object[]> countByResourceType();

    /**
     * Aggregate count grouped by status for the donut chart on dashboard.
     */
    @Query(value = "SELECT status, COUNT(*) FROM ci WHERE deleted_at IS NULL GROUP BY status",
           nativeQuery = true)
    List<Object[]> countByStatus();

    /**
     * Aggregate count grouped by environment.
     */
    @Query(value = "SELECT COALESCE(environment, 'UNSET'), COUNT(*) FROM ci WHERE deleted_at IS NULL GROUP BY environment",
           nativeQuery = true)
    List<Object[]> countByEnvironment();

    /**
     * Aggregate count grouped by business_criticality.
     */
    @Query(value = "SELECT COALESCE(business_criticality, 'UNSET'), COUNT(*) FROM ci WHERE deleted_at IS NULL GROUP BY business_criticality",
           nativeQuery = true)
    List<Object[]> countByCriticality();

    /**
     * CI nào có ít nhất 1 tag trùng với danh sách tagNames (case-insensitive).
     * Dùng bởi RuleEngine TAG_MATCH — tránh full table scan qua findAll().
     */
    @Query(value = """
            SELECT DISTINCT c.id
            FROM ci c
            JOIN ci_tag ct ON ct.ci_id = c.id
            JOIN tag t ON t.id = ct.tag_id
            WHERE c.deleted_at IS NULL
              AND LOWER(t.name) IN (:tagNamesLower)
              AND c.id <> :excludeCiId
            """, nativeQuery = true)
    List<Long> findIdsByAnyTagExcept(java.util.Collection<String> tagNamesLower, Long excludeCiId);
}
