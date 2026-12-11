package org.example.edushare.feature.post.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.hibernate.annotations.Check;

@Entity
@Check(constraints = "display_order >= 0")
@Table(name = "post_version_documents",
        uniqueConstraints = {
                @UniqueConstraint(
                        name = "uk_post_version_document",
                        columnNames = {"post_version_id", "document_id"}
                ),
                @UniqueConstraint(
                        name = "uk_post_version_document_order",
                        columnNames = {"post_version_id", "display_order"}
                )
        },
        indexes = @Index(
                name = "idx_post_version_document_document",
                columnList = "document_id"
        ))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PostVersionDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @Column(name = "created_at", nullable = false, updatable = false)
    private java.time.LocalDateTime createdAt;

    @jakarta.persistence.PrePersist
    void onCreate() {
        createdAt = createdAt == null ? java.time.LocalDateTime.now() : createdAt;
    }

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "post_version_id", nullable = false)
    private PostVersion postVersion;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "document_id", nullable = false)
    private Document document;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "document_version_id")
    private DocumentVersion documentVersion;

    @Column(name = "document_version_lock_version")
    private Long documentVersionLockVersion;

    @Column(name = "document_snapshot_hash", length = 64)
    private String documentSnapshotHash;

    @Column(name = "display_order", nullable = false)
    private Integer displayOrder;
}
