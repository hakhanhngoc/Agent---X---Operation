package vn.fpt.agentx.inventory.serviceinv.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceCiLink;

import java.util.List;
import java.util.Optional;

@Repository
public interface ServiceCiLinkRepository extends JpaRepository<ServiceCiLink, Long> {

    List<ServiceCiLink> findAllByServiceIdAndDeletedAtIsNull(Long serviceId);

    List<ServiceCiLink> findAllByCiIdAndDeletedAtIsNull(Long ciId);

    Optional<ServiceCiLink> findByServiceIdAndCiIdAndRoleAndDeletedAtIsNull(Long serviceId, Long ciId, ServiceCiLink.Role role);
}
