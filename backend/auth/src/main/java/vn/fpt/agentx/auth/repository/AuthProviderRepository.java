package vn.fpt.agentx.auth.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.auth.entity.AuthProvider;

import java.util.List;
import java.util.Optional;

@Repository
public interface AuthProviderRepository extends JpaRepository<AuthProvider, Long> {

    List<AuthProvider> findByDeletedAtIsNullOrderByCreatedAtDesc();

    Optional<AuthProvider> findByCodeAndDeletedAtIsNull(String code);

    Optional<AuthProvider> findByIdAndDeletedAtIsNull(Long id);

    List<AuthProvider> findByEnabledTrueAndDeletedAtIsNull();
}
