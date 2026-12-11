package org.example.edushare.feature.aimoderation.entity;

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

@Entity
@Table(name = "ai_moderation_reports")
@Getter @Setter
public class AiModerationReport {
    @Id private String id;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private ModerationTarget targetType;
    @Column(name = "post_version_id") private String postVersionId;
    @Column(name = "document_version_id") private String documentVersionId;
    @Column(name = "snapshot_hash", nullable = false, length = 64) private String snapshotHash;
    @Column(name = "dedupe_key", nullable = false, length = 64, unique = true) private String dedupeKey;
    @Column(nullable = false, length = 40) private String provider;
    @Column(nullable = false, length = 100) private String model;
    @Column(name = "model_used", length = 100) private String modelUsed;
    @Column(name = "prompt_version", nullable = false, length = 40) private String promptVersion;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private ModerationStatus status = ModerationStatus.PENDING;
    @Enumerated(EnumType.STRING) @Column(name = "risk_level", nullable = false, length = 20) private ModerationRisk riskLevel = ModerationRisk.UNKNOWN;
    @Column(columnDefinition = "TEXT") private String summary;
    @Column(name = "checks_json", columnDefinition = "TEXT") private String checksJson;
    @Column(name = "findings_json", columnDefinition = "TEXT") private String findingsJson;
    @Column(columnDefinition = "TEXT") private String recommendation;
    @Column(name = "scope_json", columnDefinition = "TEXT") private String scopeJson;
    @Enumerated(EnumType.STRING) @Column(name = "content_status", length = 20) private ModerationStatus contentStatus;
    @Enumerated(EnumType.STRING) @Column(name = "content_risk_level", length = 20) private ModerationRisk contentRiskLevel;
    @Column(name = "content_summary", columnDefinition = "TEXT") private String contentSummary;
    @Column(name = "content_checks_json", columnDefinition = "TEXT") private String contentChecksJson;
    @Column(name = "content_findings_json", columnDefinition = "TEXT") private String contentFindingsJson;
    @Column(name = "content_recommendation", columnDefinition = "TEXT") private String contentRecommendation;
    @Column(name = "content_model_used", length = 100) private String contentModelUsed;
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
