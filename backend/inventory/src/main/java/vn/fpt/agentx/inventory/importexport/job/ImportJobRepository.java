package vn.fpt.agentx.inventory.importexport.job;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ImportJobRepository extends JpaRepository<ImportJob, Long> {

    Page<ImportJob> findByUserIdOrderByStartedAtDesc(Long userId, Pageable pageable);

    Page<ImportJob> findByResourceTypeOrderByStartedAtDesc(String resourceType, Pageable pageable);
}
