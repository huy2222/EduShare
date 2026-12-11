package org.example.edushare.feature.quiz.repository;

import org.example.edushare.feature.quiz.entity.QuizAttempt;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface QuizAttemptRepository extends JpaRepository<QuizAttempt, String> {

    @EntityGraph(attributePaths = {"quiz", "quiz.subject"})
    Page<QuizAttempt> findByUserIdOrderByStartedAtDesc(String userId, Pageable pageable);

    @EntityGraph(attributePaths = {"quiz", "quiz.subject"})
    Page<QuizAttempt> findByUserIdAndQuizIdOrderByStartedAtDesc(String userId, String quizId, Pageable pageable);

    @EntityGraph(attributePaths = {"quiz", "quiz.subject"})
    List<QuizAttempt> findTop5ByUserIdAndQuizIdOrderByStartedAtDesc(String userId, String quizId);

    @EntityGraph(attributePaths = {
            "quiz",
            "quiz.subject",
            "quiz.sourceDocument",
            "quiz.sourceDocument.publishedVersion",
            "quiz.sourceDocument.latestVersion"
    })
    @Query("select a from QuizAttempt a where a.id = :id and a.user.id = :userId")
    Optional<QuizAttempt> findDetailedByIdAndUserId(@Param("id") String id, @Param("userId") String userId);
}
