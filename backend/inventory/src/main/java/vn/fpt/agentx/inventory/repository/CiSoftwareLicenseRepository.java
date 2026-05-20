package vn.fpt.agentx.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiSoftwareLicense;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface CiSoftwareLicenseRepository
        extends JpaRepository<CiSoftwareLicense, Long>, JpaSpecificationExecutor<CiSoftwareLicense> {

    Optional<CiSoftwareLicense> findByIdAndDeletedAtIsNull(Long id);

    List<CiSoftwareLicense> findByDeletedAtIsNullAndExpiryDateLessThanEqualOrderByExpiryDateAsc(LocalDate beforeDate);
}
