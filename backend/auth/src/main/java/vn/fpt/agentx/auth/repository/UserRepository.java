package vn.fpt.agentx.auth.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.fpt.agentx.auth.entity.User;
import vn.fpt.agentx.auth.entity.UserStatus;

import java.time.Instant;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsernameIgnoreCaseAndDeletedAtIsNull(String username);

    Optional<User> findByEmailIgnoreCaseAndDeletedAtIsNull(String email);

    Optional<User> findByIdAndDeletedAtIsNull(Long id);

    boolean existsByUsernameIgnoreCase(String username);

    boolean existsByEmailIgnoreCase(String email);

    @Query("SELECT u FROM User u WHERE u.deletedAt IS NULL AND " +
           "(LOWER(u.username) LIKE LOWER(CONCAT('%', :q, '%')) OR " +
           " LOWER(u.email) LIKE LOWER(CONCAT('%', :q, '%')) OR " +
           " LOWER(u.fullName) LIKE LOWER(CONCAT('%', :q, '%')))")
    Page<User> search(@Param("q") String query, Pageable pageable);

    Page<User> findByDeletedAtIsNull(Pageable pageable);

    long countByDeletedAtIsNull();

    @Modifying
    @Query("UPDATE User u SET u.failedLoginCount = u.failedLoginCount + 1 WHERE u.id = :id")
    void incrementFailedLogin(@Param("id") Long id);

    @Modifying
    @Query("UPDATE User u SET u.failedLoginCount = 0, u.lockedUntil = NULL WHERE u.id = :id")
    void resetFailedLogin(@Param("id") Long id);

    @Modifying
    @Query("UPDATE User u SET u.status = :status, u.lockedUntil = :lockedUntil WHERE u.id = :id")
    void updateStatus(@Param("id") Long id,
                      @Param("status") UserStatus status,
                      @Param("lockedUntil") Instant lockedUntil);

    @Modifying
    @Query("UPDATE User u SET u.lastLoginAt = :ts WHERE u.id = :id")
    void updateLastLogin(@Param("id") Long id, @Param("ts") Instant timestamp);
}
