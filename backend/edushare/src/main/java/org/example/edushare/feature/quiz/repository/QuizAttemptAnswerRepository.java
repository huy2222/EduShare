package org.example.edushare.feature.quiz.repository;

import org.example.edushare.feature.quiz.entity.QuizAttemptAnswer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface QuizAttemptAnswerRepository extends JpaRepository<QuizAttemptAnswer, String> {
    List<QuizAttemptAnswer> findAllByAttemptId(String attemptId);
    Optional<QuizAttemptAnswer> findByAttemptIdAndQuestionId(String attemptId, String questionId);
}
