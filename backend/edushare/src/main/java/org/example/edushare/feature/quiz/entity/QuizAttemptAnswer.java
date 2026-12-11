package org.example.edushare.feature.quiz.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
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

import java.time.LocalDateTime;

@Entity
@Table(name = "quiz_attempt_answers",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_quiz_attempt_answer",
                columnNames = {"attempt_id", "question_id"}
        ),
        indexes = {
                @Index(name = "idx_quiz_attempt_answer_attempt", columnList = "attempt_id")
        })
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class QuizAttemptAnswer {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "attempt_id", nullable = false)
    private QuizAttempt attempt;

    @Column(name = "question_id", nullable = false, length = 255)
    private String questionId;

    @Column(name = "selected_option_ids_json", columnDefinition = "TEXT")
    private String selectedOptionIdsJson;

    @Column(nullable = false)
    @Builder.Default
    private boolean flagged = false;

    @Column(nullable = false)
    @Builder.Default
    private boolean checked = false;

    @Column(name = "is_correct")
    private Boolean isCorrect;

    @Column(name = "points_earned")
    private Integer pointsEarned;

    @Column(name = "question_content_snapshot", columnDefinition = "TEXT")
    private String questionContentSnapshot;

    @Enumerated(EnumType.STRING)
    @Column(name = "question_type_snapshot", length = 30)
    private QuizQuestionType questionTypeSnapshot;

    @Column(name = "explanation_snapshot", columnDefinition = "TEXT")
    private String explanationSnapshot;

    @Column(name = "image_upload_id_snapshot", length = 255)
    private String imageUploadIdSnapshot;

    @Column(name = "image_alt_snapshot", length = 255)
    private String imageAltSnapshot;

    @Column(name = "options_snapshot_json", columnDefinition = "TEXT")
    private String optionsSnapshotJson;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    @PreUpdate
    void onSave() {
        updatedAt = LocalDateTime.now();
    }
}
