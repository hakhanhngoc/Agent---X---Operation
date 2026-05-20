package vn.fpt.agentx.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiSslCertificate;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface CiSslCertificateRepository
        extends JpaRepository<CiSslCertificate, Long>, JpaSpecificationExecutor<CiSslCertificate> {

    Optional<CiSslCertificate> findByIdAndDeletedAtIsNull(Long id);

    List<CiSslCertificate> findByDeletedAtIsNullAndValidToLessThanEqualOrderByValidToAsc(LocalDate beforeDate);
}
