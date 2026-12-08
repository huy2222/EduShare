package org.example.edushare.feature.aimoderation.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Risk;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Status;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Target;

@Entity
@Table(name = "ai_moderation_reports")
@Getter @Setter
public class AiModerationReport {
    @Id private String id;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private Target targetType;
    @Column(name = "post_version_id") private String postVersionId;
    @Column(name = "document_version_id") private String documentVersionId;
    @Column(name = "snapshot_hash", nullable = false, length = 64) private String snapshotHash;
    @Column(name = "dedupe_key", nullable = false, length = 64, unique = true) private String dedupeKey;
    @Column(nullable = false, length = 40) private String provider;
    @Column(nullable = false, length = 100) private String model;
    @Column(name = "model_used", length = 100) private String modelUsed;
    @Column(name = "prompt_version", nullable = false, length = 40) private String promptVersion;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private Status status = Status.PENDING;
    @Enumerated(EnumType.STRING) @Column(name = "risk_level", nullable = false, length = 20) private Risk riskLevel = Risk.UNKNOWN;
    @Column(columnDefinition = "TEXT") private String summary;
    @Column(name = "checks_json", columnDefinition = "TEXT") private String checksJson;
    @Column(name = "findings_json", columnDefinition = "TEXT") private String findingsJson;
    @Column(columnDefinition = "TEXT") private String recommendation;
    @Column(name = "scope_json", columnDefinition = "TEXT") private String scopeJson;
    @Column(columnDefinition = "TEXT") private String limitations;
    @Column(name = "error_message", length = 500) private String errorMessage;
    @Column(name = "input_tokens") private Integer inputTokens;
    @Column(name = "output_tokens") private Integer outputTokens;
    @Column(name = "processing_millis") private Long processingMillis;
    @Column(nullable = false) private int attempts;
    @Column(name = "next_attempt_at") private LocalDateTime nextAttemptAt;
    @Column(name = "claimed_at") private LocalDateTime claimedAt;
    @Column(name = "created_at", nullable = false, updatable = false) private LocalDateTime createdAt;
    @Column(name = "updated_at", nullable = false) private LocalDateTime updatedAt;
    @Version @Column(name = "lock_version", nullable = false) private Long lockVersion;

    @PrePersist void create() {
        if (id == null) id = UUID.randomUUID().toString();
        if (createdAt == null) createdAt = LocalDateTime.now();
        updatedAt = createdAt;
    }
    @PreUpdate void update() { updatedAt = LocalDateTime.now(); }
}
