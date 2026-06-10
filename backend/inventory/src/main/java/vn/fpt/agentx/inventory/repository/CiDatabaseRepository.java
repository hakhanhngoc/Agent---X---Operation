package vn.fpt.agentx.inventory.repository;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiDatabase;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CiDatabaseRepository extends JpaRepository<CiDatabase, Long>, JpaSpecificationExecutor<CiDatabase> {

    Optional<CiDatabase> findByIdAndDeletedAtIsNull(Long id);

    /**
     * Match candidate cho luồng /inventory/discovery: tìm CiDatabase đang active
     * có engine = ? AND port = ? AND host nằm trong danh sách hosts của server scan.
     * Sort theo id để output deterministic. Caller dùng {@link PageRequest#of(int, int)}
     * với size=1 để lấy 1 match.
     */
    @Query("""
        SELECT d FROM CiDatabase d
        WHERE d.deletedAt IS NULL
          AND d.engine = :engine
          AND d.port = :port
          AND d.host IN :hosts
        ORDER BY d.id
        """)
    List<CiDatabase> findMatchByEnginePortHost(
            @Param("engine") String engine,
            @Param("port") Integer port,
            @Param("hosts") Collection<String> hosts,
            org.springframework.data.domain.Pageable pageable
    );
}
