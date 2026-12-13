package org.example.edushare.feature.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import org.example.edushare.feature.academic.entity.Major;

import java.time.LocalDateTime;

@Entity
@Table(name = "profiles")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class Profile {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    String id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    User user;

    @Column(nullable = false, length = 100)
    String fullName;

    @Column(length = 1000)
    String bio;

    @Column(length = 20)
    String phone;

    @Column(length = 1024)
    String avatarObjectKey;

    @Column(length = 100)
    String avatarContentType;

    @Column(length = 1024)
    String coverObjectKey;

    @Column(length = 100)
    String coverContentType;

    @Column(length = 50)
    String cohort;

    @Builder.Default
    @Column(name = "show_email_public", nullable = false)
    boolean showEmailPublic = false;

    @Builder.Default
    @Column(name = "show_phone_public", nullable = false)
    boolean showPhonePublic = false;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "message_permission", nullable = false, length = 20)
    MessagePermission messagePermission = MessagePermission.EVERYONE;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "major_id")
    Major major;

    @Column(nullable = false, updatable = false)
    LocalDateTime createdAt;

    @Column(nullable = false)
    LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = now;
        updatedAt = now;
        if (messagePermission == null) {
            messagePermission = MessagePermission.EVERYONE;
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
