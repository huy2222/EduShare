package org.example.edushare.feature.post.entity;

import jakarta.persistence.*;
import lombok.*;
import org.example.edushare.feature.user.entity.User;
import java.time.LocalDateTime;

@Entity
@Table(name = "post_review_events", indexes =
        @Index(name = "idx_post_review_event_version_time", columnList = "post_version_id, created_at"))
@Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class PostReviewEvent {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "post_version_id", nullable = false)
    private PostVersion postVersion;

    @Column(name = "target_key", nullable = false, length = 300)
    private String targetKey;

    @Enumerated(EnumType.STRING)
    @Column(name = "previous_decision", length = 20)
    private PostReviewDecision.Decision previousDecision;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_decision", nullable = false, length = 20)
    private PostReviewDecision.Decision newDecision;

    @Column(length = 1000)
    private String reason;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "reviewer_id", nullable = false)
    private User reviewer;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() { if (createdAt == null) createdAt = LocalDateTime.now(); }
}
