package org.example.edushare.feature.quiz.service;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizOption;
import org.example.edushare.feature.quiz.entity.QuizQuestion;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;
import org.example.edushare.feature.quiz.repository.QuizOptionRepository;
import org.example.edushare.feature.quiz.repository.QuizQuestionRepository;
import org.example.edushare.feature.quiz.repository.QuizRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
public class QuizSupport {

    private final UserRepository userRepository;
    private final QuizRepository quizRepository;
    private final QuizQuestionRepository questionRepository;
    private final QuizOptionRepository optionRepository;
    private final ObjectMapper objectMapper;

    public User currentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }

    public Quiz findReadableQuiz(String quizId, User viewer) {
        Quiz quiz = quizRepository.findDetailedById(quizId, QuizStatus.DELETED)
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_NOT_FOUND));
        boolean isOwner = quiz.getCreator().getId().equals(viewer.getId());
        boolean isPublicPublished = quiz.getStatus() == QuizStatus.PUBLISHED
                && quiz.getVisibility() == QuizVisibility.PUBLIC;
        if (!isOwner && !isPublicPublished) {
            throw new AppException(ErrorCode.QUIZ_FORBIDDEN);
        }
        return quiz;
    }

    public Quiz findOwnedQuiz(String quizId, User owner) {
        Quiz quiz = quizRepository.findDetailedById(quizId, QuizStatus.DELETED)
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_NOT_FOUND));
        if (!quiz.getCreator().getId().equals(owner.getId())) {
            throw new AppException(ErrorCode.QUIZ_FORBIDDEN);
        }
        return quiz;
    }

    public List<QuestionWithOptions> loadQuestionsWithOptions(String quizId) {
        List<QuizQuestion> questions = questionRepository.findAllByQuizIdOrderByOrderIndexAsc(quizId);
        if (questions.isEmpty()) {
            return List.of();
        }
        List<String> questionIds = questions.stream().map(QuizQuestion::getId).toList();
        Map<String, List<QuizOption>> optionsByQuestionId = optionRepository
                .findAllByQuestionIdInOrderByOrderIndexAsc(questionIds)
                .stream()
                .collect(Collectors.groupingBy(
                        option -> option.getQuestion().getId(),
                        LinkedHashMap::new,
                        Collectors.toList()));
        return questions.stream()
                .map(q -> new QuestionWithOptions(q, optionsByQuestionId.getOrDefault(q.getId(), List.of())))
                .toList();
    }

    public String writeJson(Object value) {
        return objectMapper.writeValueAsString(value);
    }

    public <T> T readJson(String json, TypeReference<T> typeReference) {
        return objectMapper.readValue(json, typeReference);
    }

    public record QuestionWithOptions(QuizQuestion question, List<QuizOption> options) {}
}
