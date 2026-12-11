package org.example.edushare.feature.post.entity;

import jakarta.persistence.*;
import lombok.*;
import org.example.edushare.feature.user.entity.User;
import java.time.LocalDateTime;

@Entity
@Table(name = "post_review_decisions", uniqueConstraints =
        @UniqueConstraint(name = "uk_post_review_target", columnNames = {"post_version_id", "target_key"}))
@Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class PostReviewDecision {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "post_version_id", nullable = false)
    private PostVersion postVersion;

    @Column(name = "target_key", nullable = false, length = 300)
    private String targetKey;

    @Column(name = "document_version_id", length = 255)
    private String documentVersionId;

    @Column(name = "post_version_lock_version", nullable = false)
    private Long postVersionLockVersion;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Decision decision;

    @Column(length = 1000)
    private String reason;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "reviewer_id", nullable = false)
    private User reviewer;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Version
    @Column(name = "lock_version", nullable = false)
    private Long lockVersion;

    @PrePersist @PreUpdate
    void touch() { updatedAt = LocalDateTime.now(); }

    public enum Decision { ACCEPTED, REJECTED }
}
