package org.example.edushare.feature.aimoderation.repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.example.edushare.feature.aimoderation.entity.AiModerationReport;
import org.example.edushare.feature.aimoderation.entity.ModerationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AiModerationReportRepository extends JpaRepository<AiModerationReport, String> {
    Optional<AiModerationReport> findByDedupeKey(String dedupeKey);
    List<AiModerationReport> findByPostVersionIdOrderByCreatedAtDesc(String postVersionId);
    List<AiModerationReport> findByDocumentVersionIdOrderByCreatedAtDesc(String documentVersionId);

    @Query("select r from AiModerationReport r where r.status = :status "
            + "and (r.nextAttemptAt is null or r.nextAttemptAt <= :now) order by r.createdAt")
    List<AiModerationReport> ready(@Param("status") ModerationStatus status, @Param("now") LocalDateTime now,
                                    org.springframework.data.domain.Pageable pageable);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AiModerationReport r set r.status = :processing, r.claimedAt = :now, "
            + "r.attempts = r.attempts + 1, r.lockVersion = r.lockVersion + 1 "
            + "where r.id = :id and r.status = :pending")
    int claim(@Param("id") String id, @Param("pending") ModerationStatus pending,
              @Param("processing") ModerationStatus processing, @Param("now") LocalDateTime now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AiModerationReport r set r.status = :pending, r.claimedAt = null, "
            + "r.lockVersion = r.lockVersion + 1 where r.status = :processing and r.claimedAt < :cutoff")
    int requeueStale(@Param("pending") ModerationStatus pending, @Param("processing") ModerationStatus processing,
                     @Param("cutoff") LocalDateTime cutoff);
}
