package vn.fpt.agentx.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiNetworkDevice;

import java.util.Optional;

@Repository
public interface CiNetworkDeviceRepository
        extends JpaRepository<CiNetworkDevice, Long>, JpaSpecificationExecutor<CiNetworkDevice> {

    Optional<CiNetworkDevice> findByIdAndDeletedAtIsNull(Long id);
}
