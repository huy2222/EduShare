package org.example.edushare.feature.quiz.repository;

import org.example.edushare.feature.quiz.entity.QuizQuestion;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface QuizQuestionRepository extends JpaRepository<QuizQuestion, String> {

    @EntityGraph(attributePaths = {"imageUpload"})
    List<QuizQuestion> findAllByQuizIdOrderByOrderIndexAsc(String quizId);

    @EntityGraph(attributePaths = {"imageUpload"})
    List<QuizQuestion> findAllByQuizId(String quizId);

    void deleteAllByQuizId(String quizId);

    @Query("""
            select count(qq) > 0 from QuizQuestion qq
            join qq.quiz q
            where qq.imageUpload.id = :uploadId
              and q.status = :status
              and q.visibility = :visibility
            """)
    boolean existsAttachedToPublicPublishedQuiz(
            @Param("uploadId") String uploadId,
            @Param("status") QuizStatus status,
            @Param("visibility") QuizVisibility visibility);
}
