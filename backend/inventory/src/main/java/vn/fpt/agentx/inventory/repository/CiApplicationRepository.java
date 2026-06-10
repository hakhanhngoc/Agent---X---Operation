package vn.fpt.agentx.inventory.repository;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiApplication;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CiApplicationRepository extends JpaRepository<CiApplication, Long>, JpaSpecificationExecutor<CiApplication> {

    Optional<CiApplication> findByIdAndDeletedAtIsNull(Long id);

    /**
     * Inventory Discovery match (V15 + V16): tìm CiApplication theo 4-key
     * (host ∈ hosts, port, installPath, containerName).
     *
     * <p>installPath bắt buộc non-null ở caller (strict). port + containerName
     * nullable — dùng COALESCE để NULL=NULL match. Ví dụ container không expose
     * port (cron alpine) có port=NULL ở scan + CI cùng port=NULL → khớp.
     * containerName: non-Docker app (NULL) chỉ khớp CI cùng NULL; Docker khớp
     * đúng tên container.
     *
     * <p>Sort theo id deterministic. Caller dùng PageRequest.of(0, 1) để lấy 1 match.
     */
    @Query("""
        SELECT a FROM CiApplication a
        WHERE a.deletedAt IS NULL
          AND a.host IN :hosts
          AND COALESCE(a.port, -1) = COALESCE(:port, -1)
          AND a.installPath = :installPath
          AND COALESCE(a.containerName, '') = COALESCE(:containerName, '')
        ORDER BY a.id
        """)
    List<CiApplication> findMatchByHostPortInstallPathContainer(
            @Param("hosts") Collection<String> hosts,
            @Param("port") Integer port,
            @Param("installPath") String installPath,
            @Param("containerName") String containerName,
            Pageable pageable
    );
}
