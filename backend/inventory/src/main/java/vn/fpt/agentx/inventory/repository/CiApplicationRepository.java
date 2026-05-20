package vn.fpt.agentx.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiApplication;

import java.util.Optional;

@Repository
public interface CiApplicationRepository extends JpaRepository<CiApplication, Long>, JpaSpecificationExecutor<CiApplication> {

    Optional<CiApplication> findByIdAndDeletedAtIsNull(Long id);
}
