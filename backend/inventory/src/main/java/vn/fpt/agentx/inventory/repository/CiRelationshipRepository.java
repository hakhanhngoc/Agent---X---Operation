package vn.fpt.agentx.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiRelationship;

import java.util.List;
import java.util.Optional;

@Repository
public interface CiRelationshipRepository extends JpaRepository<CiRelationship, Long> {

    List<CiRelationship> findBySourceCiId(Long sourceCiId);

    List<CiRelationship> findByTargetCiId(Long targetCiId);

    Optional<CiRelationship> findBySourceCiIdAndTargetCiIdAndRelationshipType(
            Long sourceCiId, Long targetCiId, String relationshipType);

    /**
     * Downstream impact analysis via recursive CTE.
     * Returns a flat list of {ciId, depth}.
     */
    @Query(value = """
            WITH RECURSIVE downstream AS (
              SELECT target_ci_id AS ci_id, 1 AS depth, ARRAY[source_ci_id, target_ci_id] AS path
              FROM ci_relationship WHERE source_ci_id = :rootId
              UNION ALL
              SELECT r.target_ci_id, d.depth + 1, d.path || r.target_ci_id
              FROM ci_relationship r
              JOIN downstream d ON r.source_ci_id = d.ci_id
              WHERE d.depth < :maxDepth AND NOT (r.target_ci_id = ANY(d.path))
            )
            SELECT DISTINCT ci_id, MIN(depth) AS min_depth
            FROM downstream GROUP BY ci_id ORDER BY min_depth, ci_id
            """, nativeQuery = true)
    List<Object[]> findDownstream(@Param("rootId") Long rootId, @Param("maxDepth") int maxDepth);

    /**
     * Upstream impact: CI nào sẽ "thiếu" nếu rootId không hoạt động (CI mà rootId phụ thuộc lên).
     * Đi ngược chiều quan hệ — từ target_ci_id về source_ci_id.
     */
    @Query(value = """
            WITH RECURSIVE upstream AS (
              SELECT source_ci_id AS ci_id, 1 AS depth, ARRAY[target_ci_id, source_ci_id] AS path
              FROM ci_relationship WHERE target_ci_id = :rootId
              UNION ALL
              SELECT r.source_ci_id, u.depth + 1, u.path || r.source_ci_id
              FROM ci_relationship r
              JOIN upstream u ON r.target_ci_id = u.ci_id
              WHERE u.depth < :maxDepth AND NOT (r.source_ci_id = ANY(u.path))
            )
            SELECT DISTINCT ci_id, MIN(depth) AS min_depth
            FROM upstream GROUP BY ci_id ORDER BY min_depth, ci_id
            """, nativeQuery = true)
    List<Object[]> findUpstream(@Param("rootId") Long rootId, @Param("maxDepth") int maxDepth);

    /**
     * Bidirectional subgraph reachable from rootId within maxDepth hops.
     * Returns edge rows: id, source_ci_id, target_ci_id, relationship_type, depth
     * Depth = shortest hops from root (counting either direction as 1 hop).
     */
    @Query(value = """
            WITH RECURSIVE reachable(ci_id, depth) AS (
              SELECT :rootId, 0
              UNION
              SELECT CASE WHEN r.source_ci_id = re.ci_id THEN r.target_ci_id ELSE r.source_ci_id END,
                     re.depth + 1
              FROM ci_relationship r
              JOIN reachable re ON (
                (:outgoing AND r.source_ci_id = re.ci_id) OR
                (:incoming AND r.target_ci_id = re.ci_id)
              )
              WHERE re.depth < :maxDepth
            ),
            shortest AS (
              SELECT ci_id, MIN(depth) AS depth FROM reachable GROUP BY ci_id
            )
            SELECT DISTINCT r.id, r.source_ci_id, r.target_ci_id, r.relationship_type,
                   LEAST(s1.depth, s2.depth) AS depth
            FROM ci_relationship r
            JOIN shortest s1 ON s1.ci_id = r.source_ci_id
            JOIN shortest s2 ON s2.ci_id = r.target_ci_id
            WHERE LEAST(s1.depth, s2.depth) < :maxDepth
            """, nativeQuery = true)
    List<Object[]> findSubgraphEdges(@Param("rootId") Long rootId,
                                     @Param("maxDepth") int maxDepth,
                                     @Param("outgoing") boolean outgoing,
                                     @Param("incoming") boolean incoming);
}
