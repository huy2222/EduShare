package org.example.edushare.feature.quiz.repository;

import org.example.edushare.feature.quiz.entity.QuizOption;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface QuizOptionRepository extends JpaRepository<QuizOption, String> {
    List<QuizOption> findAllByQuestionIdInOrderByOrderIndexAsc(Collection<String> questionIds);
}
