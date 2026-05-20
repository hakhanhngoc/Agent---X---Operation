package vn.fpt.agentx.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiCloudResource;

import java.util.Optional;

@Repository
public interface CiCloudResourceRepository
        extends JpaRepository<CiCloudResource, Long>, JpaSpecificationExecutor<CiCloudResource> {

    Optional<CiCloudResource> findByIdAndDeletedAtIsNull(Long id);
}
