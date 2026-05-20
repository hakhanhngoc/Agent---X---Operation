package vn.fpt.agentx.inventory.itsm.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.itsm.entity.CiTicketLink;

import java.util.List;
import java.util.Optional;

@Repository
public interface CiTicketLinkRepository extends JpaRepository<CiTicketLink, Long> {

    Optional<CiTicketLink> findByIdAndDeletedAtIsNull(Long id);

    Optional<CiTicketLink> findByConfigIdAndExternalIdAndDeletedAtIsNull(Long configId, String externalId);

    List<CiTicketLink> findByCiIdAndDeletedAtIsNullOrderByOpenedAtDesc(Long ciId);

    Page<CiTicketLink> findByDeletedAtIsNullOrderByOpenedAtDesc(Pageable pageable);

    Page<CiTicketLink> findByConfigIdAndDeletedAtIsNullOrderByOpenedAtDesc(Long configId, Pageable pageable);
}
