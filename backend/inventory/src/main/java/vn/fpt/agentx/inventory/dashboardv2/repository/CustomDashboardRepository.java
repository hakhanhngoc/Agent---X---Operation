package vn.fpt.agentx.inventory.dashboardv2.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.dashboardv2.entity.CustomDashboard;

import java.util.List;
import java.util.Optional;

@Repository
public interface CustomDashboardRepository extends JpaRepository<CustomDashboard, Long> {

    Optional<CustomDashboard> findByIdAndDeletedAtIsNull(Long id);

    Optional<CustomDashboard> findByCodeAndDeletedAtIsNull(String code);

    boolean existsByCodeAndDeletedAtIsNull(String code);

    /**
     * Lấy mọi dashboard mà user thấy được: system shared + owner_id IS NULL + owner_id = :userId.
     */
    @Query("""
            SELECT d FROM CustomDashboard d
            WHERE d.deletedAt IS NULL
              AND (d.isSystem = TRUE OR d.ownerId IS NULL OR d.ownerId = :userId)
            ORDER BY d.sortOrder ASC, d.id ASC
            """)
    List<CustomDashboard> findVisibleTo(@Param("userId") Long userId);
}
