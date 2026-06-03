package vn.fpt.agentx.inventory.serviceinv.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;

import java.util.List;
import java.util.Optional;

@Repository
public interface ServiceInstanceRepository extends JpaRepository<ServiceInstance, Long>, JpaSpecificationExecutor<ServiceInstance> {

    Optional<ServiceInstance> findByIdAndDeletedAtIsNull(Long id);

    boolean existsByCodeAndDeletedAtIsNull(String code);

    /**
     * Tìm các service đang link tới 1 CI cụ thể (dùng cho CI detail page "Services using this CI").
     */
    @Query("""
            SELECT s FROM ServiceInstance s
            WHERE s.id IN (
                SELECT l.serviceId FROM ServiceCiLink l
                WHERE l.ciId = :ciId AND l.deletedAt IS NULL
            ) AND s.deletedAt IS NULL
            ORDER BY s.serviceType, s.name
            """)
    List<ServiceInstance> findServicesUsingCi(@Param("ciId") Long ciId);
}
