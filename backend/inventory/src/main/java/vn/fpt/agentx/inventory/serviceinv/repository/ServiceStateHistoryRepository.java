package vn.fpt.agentx.inventory.serviceinv.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceStateHistory;

import java.util.List;

@Repository
public interface ServiceStateHistoryRepository extends JpaRepository<ServiceStateHistory, Long> {

    List<ServiceStateHistory> findAllByServiceIdOrderByOccurredAtDesc(Long serviceId);
}
