package org.example.edushare.feature.auth.repository;

import jakarta.persistence.LockModeType;
import org.example.edushare.feature.auth.entity.RefreshToken;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from RefreshToken t join fetch t.user where t.tokenHash = :hash")
    Optional<RefreshToken> findByHashForUpdate(@Param("hash") String hash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from RefreshToken t where t.id = :id and t.user.email = :email")
    Optional<RefreshToken> findOwnedForUpdate(@Param("id") Long id, @Param("email") String email);

    @Query("select t from RefreshToken t where t.user.email = :email and t.revokedAt is null and t.expiresAt > :now order by t.createdAt desc")
    List<RefreshToken> findActiveByEmail(@Param("email") String email, @Param("now") Instant now);

    @Modifying
    @Query("update RefreshToken t set t.revokedAt = :now where t.user.id = :userId and t.revokedAt is null")
    int revokeAll(@Param("userId") String userId, @Param("now") Instant now);

    @Query("select t from RefreshToken t where t.expiresAt < :cutoff or t.revokedAt < :cutoff order by t.id")
    List<RefreshToken> findCleanupBatch(@Param("cutoff") Instant cutoff, Pageable pageable);
}
