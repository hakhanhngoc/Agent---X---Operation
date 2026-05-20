package vn.fpt.agentx.inventory.itsm.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.itsm.entity.TicketStatusHistory;

import java.util.List;

@Repository
public interface TicketStatusHistoryRepository extends JpaRepository<TicketStatusHistory, Long> {

    List<TicketStatusHistory> findByLinkIdOrderByChangedAtDesc(Long linkId);
}
