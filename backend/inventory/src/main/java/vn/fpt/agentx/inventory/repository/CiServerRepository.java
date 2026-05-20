package vn.fpt.agentx.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiServer;

import java.util.List;
import java.util.Optional;

@Repository
public interface CiServerRepository extends JpaRepository<CiServer, Long>, JpaSpecificationExecutor<CiServer> {

    Optional<CiServer> findByIdAndDeletedAtIsNull(Long id);

    @Query("SELECT s FROM CiServer s WHERE s.deletedAt IS NULL AND " +
           "(LOWER(s.hostname) = LOWER(:hostname) OR LOWER(s.fqdn) = LOWER(:hostname))")
    List<CiServer> findByHostnameOrFqdn(@Param("hostname") String hostname);

    @Query("SELECT s FROM CiServer s WHERE s.deletedAt IS NULL AND " +
           "(s.ipPrivate = :ip OR s.ipPublic = :ip)")
    List<CiServer> findByIp(@Param("ip") String ip);

    @Query("SELECT s FROM CiServer s WHERE s.deletedAt IS NULL AND s.serialNumber = :serial")
    List<CiServer> findBySerialNumber(@Param("serial") String serial);

    @Query("SELECT s FROM CiServer s WHERE s.deletedAt IS NULL AND LOWER(s.macAddress) = LOWER(:mac)")
    List<CiServer> findByMacAddress(@Param("mac") String mac);
}
