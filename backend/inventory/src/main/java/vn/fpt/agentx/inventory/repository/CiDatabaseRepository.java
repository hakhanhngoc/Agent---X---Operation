package vn.fpt.agentx.inventory.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.entity.CiDatabase;

import java.util.Optional;

@Repository
public interface CiDatabaseRepository extends JpaRepository<CiDatabase, Long>, JpaSpecificationExecutor<CiDatabase> {

    Optional<CiDatabase> findByIdAndDeletedAtIsNull(Long id);
}
