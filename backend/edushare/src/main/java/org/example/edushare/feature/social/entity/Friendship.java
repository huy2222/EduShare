package org.example.edushare.feature.social.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.example.edushare.feature.user.entity.User;

import java.time.LocalDateTime;

@Entity
@Table(name = "friendships",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_friendships_pair_key", columnNames = "pair_key")
        },
        indexes = {
                @Index(name = "idx_friendships_requester_status", columnList = "requester_id, status"),
                @Index(name = "idx_friendships_addressee_status", columnList = "addressee_id, status")
        })
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Friendship {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "requester_id", nullable = false, foreignKey = @ForeignKey(name = "fk_friendships_requester"))
    private User requester;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "addressee_id", nullable = false, foreignKey = @ForeignKey(name = "fk_friendships_addressee"))
    private User addressee;

    @Column(name = "pair_key", nullable = false, length = 512)
    private String pairKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private FriendshipStatus status = FriendshipStatus.PENDING;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Column(name = "accepted_at")
    private LocalDateTime acceptedAt;

    public static String buildPairKey(String userIdA, String userIdB) {
        if (userIdA == null || userIdB == null) {
            throw new IllegalArgumentException("User IDs must not be null");
        }
        return userIdA.compareTo(userIdB) <= 0 ? userIdA + ":" + userIdB : userIdB + ":" + userIdA;
    }

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = createdAt == null ? now : createdAt;
        updatedAt = now;
        if (status == null) {
            status = FriendshipStatus.PENDING;
        }
        if (pairKey == null && requester != null && addressee != null) {
            pairKey = buildPairKey(requester.getId(), addressee.getId());
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
