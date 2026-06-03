package vn.fpt.agentx.inventory.serviceinv.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceRelationship;

import java.util.List;
import java.util.Optional;

@Repository
public interface ServiceRelationshipRepository extends JpaRepository<ServiceRelationship, Long> {

    List<ServiceRelationship> findAllByParentId(Long parentId);

    List<ServiceRelationship> findAllByChildId(Long childId);

    Optional<ServiceRelationship> findByParentIdAndChildIdAndRelationType(Long parentId, Long childId, ServiceRelationship.RelationType type);

    /**
     * Recursive CTE — lấy toàn bộ descendants (children, grand-children…) của 1 service.
     * Có cycle detection qua array path.
     */
    @Query(value = """
            WITH RECURSIVE descendants AS (
                SELECT child_id, parent_id, 1 AS depth, ARRAY[parent_id] AS path
                FROM service_relationship
                WHERE parent_id = :parentId
                UNION ALL
                SELECT r.child_id, r.parent_id, d.depth + 1, d.path || r.parent_id
                FROM service_relationship r
                JOIN descendants d ON r.parent_id = d.child_id
                WHERE NOT r.parent_id = ANY(d.path) AND d.depth < 10
            )
            SELECT DISTINCT child_id FROM descendants
            """, nativeQuery = true)
    List<Long> findAllDescendantIds(@Param("parentId") Long parentId);

    /**
     * Recursive CTE ngược chiều — tìm tất cả ancestors của 1 service. Dùng để check
     * có tạo cycle hay không trước khi insert quan hệ mới.
     */
    @Query(value = """
            WITH RECURSIVE ancestors AS (
                SELECT parent_id, child_id, 1 AS depth, ARRAY[child_id] AS path
                FROM service_relationship
                WHERE child_id = :childId
                UNION ALL
                SELECT r.parent_id, r.child_id, a.depth + 1, a.path || r.child_id
                FROM service_relationship r
                JOIN ancestors a ON r.child_id = a.parent_id
                WHERE NOT r.child_id = ANY(a.path) AND a.depth < 10
            )
            SELECT DISTINCT parent_id FROM ancestors
            """, nativeQuery = true)
    List<Long> findAllAncestorIds(@Param("childId") Long childId);
}
