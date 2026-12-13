package org.example.edushare.feature.social.repository;

import org.example.edushare.feature.social.entity.UserBlock;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserBlockRepository extends JpaRepository<UserBlock, String> {

    Optional<UserBlock> findByBlockerIdAndBlockedId(String blockerId, String blockedId);

    boolean existsByBlockerIdAndBlockedId(String blockerId, String blockedId);

    @Query("""
            select case when b.blocker.id = :userId then b.blocked.id else b.blocker.id end
            from UserBlock b
            where b.blocker.id = :userId or b.blocked.id = :userId
            """)
    List<String> findAllBlockedIdsInvolving(@Param("userId") String userId);

    @EntityGraph(attributePaths = {
            "blocked", "blocked.profile", "blocked.profile.major", "blocked.profile.major.faculty"
    })
    Page<UserBlock> findByBlockerIdOrderByCreatedAtDesc(String blockerId, Pageable pageable);

    long countByBlockerId(String blockerId);
}
