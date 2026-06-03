package vn.fpt.agentx.inventory.serviceinv.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceSpecification;

import java.util.Optional;

@Repository
public interface ServiceSpecificationRepository extends JpaRepository<ServiceSpecification, Long>, JpaSpecificationExecutor<ServiceSpecification> {

    Optional<ServiceSpecification> findByIdAndDeletedAtIsNull(Long id);

    boolean existsByCodeAndDeletedAtIsNull(String code);
}
