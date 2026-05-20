package vn.fpt.agentx.inventory.discovery.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryCredential;

import java.util.List;
import java.util.Optional;

@Repository
public interface DiscoveryCredentialRepository extends JpaRepository<DiscoveryCredential, Long> {

    List<DiscoveryCredential> findByDeletedAtIsNullOrderByCreatedAtDesc();

    Optional<DiscoveryCredential> findByIdAndDeletedAtIsNull(Long id);
}
