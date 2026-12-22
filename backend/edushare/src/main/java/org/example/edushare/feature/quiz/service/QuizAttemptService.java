package org.example.edushare.feature.quiz.service;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.quiz.QuizImageUrls;
import org.example.edushare.feature.quiz.dto.request.CheckAttemptAnswerRequest;
import org.example.edushare.feature.quiz.dto.request.SaveAttemptAnswerRequest;
import org.example.edushare.feature.quiz.dto.request.StartQuizAttemptRequest;
import org.example.edushare.feature.quiz.dto.request.SubmitQuizAttemptRequest;
import org.example.edushare.feature.quiz.dto.response.CheckAttemptAnswerResponse;
import org.example.edushare.feature.quiz.dto.response.QuizAttemptPageResponse;
import org.example.edushare.feature.quiz.dto.response.QuizAttemptPlayResponse;
import org.example.edushare.feature.quiz.dto.response.QuizAttemptResultResponse;
import org.example.edushare.feature.quiz.dto.response.QuizAttemptStateResponse;
import org.example.edushare.feature.quiz.dto.response.QuizAttemptSummaryResponse;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizAttempt;
import org.example.edushare.feature.quiz.entity.QuizAttemptAnswer;
import org.example.edushare.feature.quiz.entity.QuizAttemptMode;
import org.example.edushare.feature.quiz.entity.QuizAttemptStatus;
import org.example.edushare.feature.quiz.entity.QuizOption;
import org.example.edushare.feature.quiz.entity.QuizQuestion;
import org.example.edushare.feature.quiz.entity.QuizQuestionType;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.repository.QuizAttemptAnswerRepository;
import org.example.edushare.feature.quiz.repository.QuizAttemptRepository;
import org.example.edushare.feature.quiz.repository.QuizRepository;
import org.example.edushare.feature.quiz.service.QuizSupport.QuestionWithOptions;
import org.example.edushare.feature.user.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import tools.jackson.core.type.TypeReference;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class QuizAttemptService {

    private static final TypeReference<List<QuestionOrderEntry>> ORDER_LIST_TYPE = new TypeReference<>() {};
    private static final TypeReference<List<String>> STRING_LIST_TYPE = new TypeReference<>() {};
    private static final TypeReference<List<OptionSnapshot>> OPTION_SNAPSHOT_TYPE = new TypeReference<>() {};

    private final QuizSupport support;
    private final QuizRepository quizRepository;
    private final QuizAttemptRepository attemptRepository;
    private final QuizAttemptAnswerRepository answerRepository;

    @Transactional
    public QuizAttemptPlayResponse startAttempt(String quizId, StartQuizAttemptRequest request) {
        User user = support.currentUser();
        Quiz quiz = support.findReadableQuiz(quizId, user);
        if (quiz.getStatus() == QuizStatus.HIDDEN) {
            throw new AppException(ErrorCode.QUIZ_FORBIDDEN);
        }
        List<QuestionWithOptions> allQuestions = support.loadQuestionsWithOptions(quiz.getId());
        if (allQuestions.isEmpty()) {
            throw new AppException(ErrorCode.QUIZ_EMPTY_QUESTIONS);
        }

        List<QuestionWithOptions> selectedQuestions = allQuestions;
        String retryAttemptId = StringUtils.hasText(request.getRetryWrongOfAttemptId())
                ? request.getRetryWrongOfAttemptId().trim()
                : null;
        if (retryAttemptId != null) {
            QuizAttempt previous = attemptRepository.findDetailedByIdAndUserId(retryAttemptId, user.getId())
                    .orElseThrow(() -> new AppException(ErrorCode.QUIZ_ATTEMPT_NOT_FOUND));
            if (!previous.getQuiz().getId().equals(quiz.getId())
                    || previous.getStatus() != QuizAttemptStatus.SUBMITTED) {
                throw new AppException(ErrorCode.QUIZ_INVALID_DATA);
            }
            Set<String> wrongQuestionIds = answerRepository.findAllByAttemptId(previous.getId()).stream()
                    .filter(answer -> !Boolean.TRUE.equals(answer.getIsCorrect()))
                    .map(QuizAttemptAnswer::getQuestionId)
                    .collect(Collectors.toSet());
            selectedQuestions = allQuestions.stream()
                    .filter(item -> wrongQuestionIds.contains(item.question().getId()))
                    .toList();
            if (selectedQuestions.isEmpty()) {
                throw new AppException(ErrorCode.QUIZ_NO_WRONG_QUESTIONS);
            }
        }

        boolean shuffleQ = request.getShuffleQuestions() != null
                ? request.getShuffleQuestions()
                : quiz.isShuffleQuestions();
        boolean shuffleO = request.getShuffleOptions() != null
                ? request.getShuffleOptions()
                : quiz.isShuffleOptions();

        List<QuestionWithOptions> orderedQuestions = new ArrayList<>(selectedQuestions);
        if (shuffleQ) {
            Collections.shuffle(orderedQuestions);
        }

        List<QuestionOrderEntry> orderEntries = new ArrayList<>();
        int maxScore = 0;
        for (QuestionWithOptions entry : orderedQuestions) {
            maxScore += entry.question().getPoints();
            List<String> optionIds = entry.options().stream().map(QuizOption::getId).collect(Collectors.toList());
            if (shuffleO && entry.question().getQuestionType() != QuizQuestionType.TRUE_FALSE) {
                Collections.shuffle(optionIds);
            }
            orderEntries.add(new QuestionOrderEntry(entry.question().getId(), optionIds, entry.question().getPoints()));
        }

        Integer timeLimit = request.getMode() == QuizAttemptMode.EXAM ? quiz.getTimeLimitSeconds() : null;
        QuizAttempt attempt = attemptRepository.saveAndFlush(QuizAttempt.builder()
                .quiz(quiz)
                .user(user)
                .mode(request.getMode())
                .status(QuizAttemptStatus.IN_PROGRESS)
                .retryWrongOfAttemptId(retryAttemptId)
                .questionOrderJson(support.writeJson(orderEntries))
                .timeLimitSeconds(timeLimit)
                .totalQuestions(orderedQuestions.size())
                .maxScore(maxScore)
                .build());

        quiz.setAttemptCount(quiz.getAttemptCount() + 1);
        quizRepository.save(quiz);

        return buildPlayResponse(attempt, orderedQuestions, orderEntries, Map.of());
    }

    @Transactional(readOnly = true)
    public QuizAttemptStateResponse getAttempt(String attemptId) {
        User user = support.currentUser();
        QuizAttempt attempt = attemptRepository.findDetailedByIdAndUserId(attemptId, user.getId())
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_ATTEMPT_NOT_FOUND));

        List<QuestionOrderEntry> orderEntries = support.readJson(attempt.getQuestionOrderJson(), ORDER_LIST_TYPE);
        Map<String, QuizAttemptAnswer> answerMap = answerRepository.findAllByAttemptId(attempt.getId()).stream()
                .collect(Collectors.toMap(QuizAttemptAnswer::getQuestionId, Function.identity()));

        if (attempt.getStatus() == QuizAttemptStatus.SUBMITTED) {
            return QuizAttemptStateResponse.builder()
                    .status(QuizAttemptStatus.SUBMITTED)
                    .result(buildResultFromSnapshots(attempt, orderEntries, answerMap))
                    .build();
        }

        List<QuestionWithOptions> questions = support.loadQuestionsWithOptions(attempt.getQuiz().getId());
        return QuizAttemptStateResponse.builder()
                .status(QuizAttemptStatus.IN_PROGRESS)
                .play(buildPlayResponse(attempt, questions, orderEntries, answerMap))
                .build();
    }

    @Transactional
    public void saveAnswer(String attemptId, String questionId, SaveAttemptAnswerRequest request) {
        User user = support.currentUser();
        QuizAttempt attempt = attemptRepository.findDetailedByIdAndUserId(attemptId, user.getId())
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_ATTEMPT_NOT_FOUND));
        if (attempt.getStatus() != QuizAttemptStatus.IN_PROGRESS) {
            throw new AppException(ErrorCode.QUIZ_ATTEMPT_ALREADY_SUBMITTED);
        }

        QuestionWithOptions target = findQuestionInAttempt(attempt, questionId);
        List<String> selectedIds = sanitizeOptionIds(request.getSelectedOptionIds(), target.options());

        QuizAttemptAnswer answer = answerRepository.findByAttemptIdAndQuestionId(attempt.getId(), questionId)
                .orElseGet(() -> QuizAttemptAnswer.builder()
                        .attempt(attempt)
                        .questionId(questionId)
                        .build());
        answer.setSelectedOptionIdsJson(support.writeJson(selectedIds));
        answer.setFlagged(request.isFlagged());
        answerRepository.save(answer);
    }

    @Transactional
    public CheckAttemptAnswerResponse checkAnswer(String attemptId, String questionId, CheckAttemptAnswerRequest request) {
        User user = support.currentUser();
        QuizAttempt attempt = attemptRepository.findDetailedByIdAndUserId(attemptId, user.getId())
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_ATTEMPT_NOT_FOUND));
        if (attempt.getStatus() != QuizAttemptStatus.IN_PROGRESS) {
            throw new AppException(ErrorCode.QUIZ_ATTEMPT_ALREADY_SUBMITTED);
        }
        if (attempt.getMode() != QuizAttemptMode.PRACTICE) {
            throw new AppException(ErrorCode.QUIZ_ATTEMPT_MODE_UNSUPPORTED);
        }

        List<QuestionOrderEntry> orderEntries = support.readJson(attempt.getQuestionOrderJson(), ORDER_LIST_TYPE);
        QuestionOrderEntry orderEntry = orderEntries.stream()
                .filter(entry -> entry.questionId().equals(questionId))
                .findFirst()
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_INVALID_DATA));

        QuestionWithOptions target = findQuestionInAttempt(attempt, questionId);
        List<String> selectedIds = sanitizeOptionIds(request.getSelectedOptionIds(), target.options());

        List<String> correctIds = target.options().stream()
                .filter(QuizOption::isCorrect)
                .map(QuizOption::getId)
                .toList();
        boolean isCorrect = !selectedIds.isEmpty() && new HashSet<>(selectedIds).equals(new HashSet<>(correctIds));
        int earned = isCorrect ? target.question().getPoints() : 0;

        QuizAttemptAnswer answer = answerRepository.findByAttemptIdAndQuestionId(attempt.getId(), questionId)
                .orElseGet(() -> QuizAttemptAnswer.builder()
                        .attempt(attempt)
                        .questionId(questionId)
                        .build());
        answer.setSelectedOptionIdsJson(support.writeJson(selectedIds));
        answer.setChecked(true);
        answer.setIsCorrect(isCorrect);
        answer.setPointsEarned(earned);
        populateSnapshot(answer, target, orderEntry.optionIds());
        answerRepository.save(answer);

        return CheckAttemptAnswerResponse.builder()
                .questionId(questionId)
                .selectedOptionIds(selectedIds)
                .correctOptionIds(correctIds)
                .isCorrect(isCorrect)
                .pointsEarned(earned)
                .explanation(target.question().getExplanation())
                .build();
    }

    @Transactional
    public QuizAttemptResultResponse submitAttempt(String attemptId, SubmitQuizAttemptRequest request) {
        User user = support.currentUser();
        QuizAttempt attempt = attemptRepository.findDetailedByIdAndUserId(attemptId, user.getId())
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_ATTEMPT_NOT_FOUND));
        if (attempt.getStatus() != QuizAttemptStatus.IN_PROGRESS) {
            throw new AppException(ErrorCode.QUIZ_ATTEMPT_ALREADY_SUBMITTED);
        }

        List<QuestionOrderEntry> orderEntries = support.readJson(attempt.getQuestionOrderJson(), ORDER_LIST_TYPE);
        Map<String, QuestionWithOptions> questionMap = support.loadQuestionsWithOptions(attempt.getQuiz().getId()).stream()
                .collect(Collectors.toMap(item -> item.question().getId(), Function.identity()));

        Map<String, QuizAttemptAnswer> answerMap = answerRepository.findAllByAttemptId(attempt.getId()).stream()
                .collect(Collectors.toMap(QuizAttemptAnswer::getQuestionId, Function.identity(), (a, b) -> a, HashMap::new));

        if (request != null && request.getAnswers() != null) {
            for (SubmitQuizAttemptRequest.AnswerEntry entry : request.getAnswers()) {
                QuestionWithOptions qwo = questionMap.get(entry.getQuestionId());
                if (qwo == null) {
                    continue;
                }
                List<String> selectedIds = sanitizeOptionIds(entry.getSelectedOptionIds(), qwo.options());
                QuizAttemptAnswer answer = answerMap.computeIfAbsent(entry.getQuestionId(), qId ->
                        QuizAttemptAnswer.builder().attempt(attempt).questionId(qId).build());
                answer.setSelectedOptionIdsJson(support.writeJson(selectedIds));
                answer.setFlagged(entry.isFlagged());
            }
        }

        int totalScore = 0;
        int maxScore = 0;
        int correctCount = 0;
        List<QuizAttemptAnswer> toSave = new ArrayList<>();

        for (QuestionOrderEntry orderEntry : orderEntries) {
            String qId = orderEntry.questionId();
            QuizAttemptAnswer answer = answerMap.computeIfAbsent(qId, id ->
                    QuizAttemptAnswer.builder()
                            .attempt(attempt)
                            .questionId(id)
                            .selectedOptionIdsJson("[]")
                            .build());
            List<String> selectedIds = readStringList(answer.getSelectedOptionIdsJson());
            QuestionWithOptions qwo = questionMap.get(qId);

            if (qwo != null) {
                QuizQuestion q = qwo.question();
                Set<String> validIds = qwo.options().stream().map(QuizOption::getId).collect(Collectors.toSet());
                selectedIds = selectedIds.stream().filter(validIds::contains).distinct().toList();
                Set<String> correctIds = qwo.options().stream()
                        .filter(QuizOption::isCorrect)
                        .map(QuizOption::getId)
                        .collect(Collectors.toSet());
                boolean isCorrect = !selectedIds.isEmpty() && new HashSet<>(selectedIds).equals(correctIds);
                int earned = isCorrect ? q.getPoints() : 0;

                maxScore += q.getPoints();
                totalScore += earned;
                if (isCorrect) {
                    correctCount += 1;
                }

                answer.setSelectedOptionIdsJson(support.writeJson(selectedIds));
                answer.setIsCorrect(isCorrect);
                answer.setPointsEarned(earned);
                populateSnapshot(answer, qwo, orderEntry.optionIds());
            } else {
                // Question was removed while attempt was in progress; grade from any existing snapshot or zero.
                boolean isCorrect = Boolean.TRUE.equals(answer.getIsCorrect());
                int earned = answer.getPointsEarned() != null ? answer.getPointsEarned() : 0;
                if (isCorrect) {
                    correctCount += 1;
                }
                totalScore += earned;
                maxScore += Math.max(earned, 1);
            }
            toSave.add(answer);
        }

        answerRepository.saveAll(toSave);

        LocalDateTime now = LocalDateTime.now();
        int duration = Math.max(0, (int) Duration.between(attempt.getStartedAt(), now).getSeconds());
        attempt.setStatus(QuizAttemptStatus.SUBMITTED);
        attempt.setTotalQuestions(orderEntries.size());
        attempt.setCorrectCount(correctCount);
        attempt.setScore(totalScore);
        attempt.setMaxScore(maxScore);
        attempt.setDurationSeconds(duration);
        attempt.setSubmittedAt(now);
        attemptRepository.save(attempt);

        Map<String, QuizAttemptAnswer> savedMap = toSave.stream()
                .collect(Collectors.toMap(QuizAttemptAnswer::getQuestionId, Function.identity()));
        return buildResultFromSnapshots(attempt, orderEntries, savedMap);
    }

    @Transactional(readOnly = true)
    public QuizAttemptPageResponse myAttempts(String quizId, int page, int size) {
        User user = support.currentUser();
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        Page<QuizAttempt> result = StringUtils.hasText(quizId)
                ? attemptRepository.findByUserIdAndQuizIdOrderByStartedAtDesc(
                        user.getId(), quizId.trim(), PageRequest.of(safePage, safeSize))
                : attemptRepository.findByUserIdOrderByStartedAtDesc(
                        user.getId(), PageRequest.of(safePage, safeSize));
        return QuizAttemptPageResponse.from(result);
    }

    private QuizAttemptPlayResponse buildPlayResponse(
            QuizAttempt attempt,
            List<QuestionWithOptions> allQuestions,
            List<QuestionOrderEntry> orderEntries,
            Map<String, QuizAttemptAnswer> answerMap) {
        Map<String, QuestionWithOptions> questionMap = allQuestions.stream()
                .collect(Collectors.toMap(item -> item.question().getId(), Function.identity()));

        List<QuizAttemptPlayResponse.PlayQuestion> playQuestions = new ArrayList<>();
        for (int index = 0; index < orderEntries.size(); index++) {
            QuestionOrderEntry entry = orderEntries.get(index);
            QuestionWithOptions qwo = questionMap.get(entry.questionId());
            if (qwo == null) {
                continue;
            }
            QuizQuestion q = qwo.question();
            Map<String, QuizOption> optionMap = qwo.options().stream()
                    .collect(Collectors.toMap(QuizOption::getId, Function.identity()));

            List<QuizAttemptPlayResponse.PlayOption> playOptions = new ArrayList<>();
            for (String optId : entry.optionIds()) {
                QuizOption opt = optionMap.get(optId);
                if (opt != null) {
                    playOptions.add(QuizAttemptPlayResponse.PlayOption.builder()
                            .id(opt.getId())
                            .content(opt.getContent())
                            .build());
                }
            }

            QuizAttemptAnswer savedAnswer = answerMap.get(q.getId());
            List<String> selectedIds = savedAnswer != null
                    ? readStringList(savedAnswer.getSelectedOptionIdsJson())
                    : List.of();
            boolean flagged = savedAnswer != null && savedAnswer.isFlagged();
            boolean showFeedback = attempt.getMode() == QuizAttemptMode.PRACTICE
                    && savedAnswer != null
                    && savedAnswer.isChecked();

            List<String> correctOptionIds = showFeedback
                    ? qwo.options().stream().filter(QuizOption::isCorrect).map(QuizOption::getId).toList()
                    : null;

            playQuestions.add(QuizAttemptPlayResponse.PlayQuestion.builder()
                    .questionId(q.getId())
                    .orderIndex(index)
                    .questionType(q.getQuestionType())
                    .content(q.getContent())
                    .imageUrl(q.getImageUpload() != null ? QuizImageUrls.forUpload(q.getImageUpload().getId()) : null)
                    .imageAlt(q.getImageAlt())
                    .points(q.getPoints())
                    .options(playOptions)
                    .selectedOptionIds(selectedIds)
                    .flagged(flagged)
                    .checked(showFeedback)
                    .isCorrect(showFeedback ? savedAnswer.getIsCorrect() : null)
                    .correctOptionIds(correctOptionIds)
                    .explanation(showFeedback ? q.getExplanation() : null)
                    .build());
        }

        Quiz quiz = attempt.getQuiz();
        return QuizAttemptPlayResponse.builder()
                .attemptId(attempt.getId())
                .quizId(quiz.getId())
                .quizTitle(quiz.getTitle())
                .subjectCode(quiz.getSubject().getCode())
                .subjectName(quiz.getSubject().getName())
                .mode(attempt.getMode())
                .status(attempt.getStatus())
                .timeLimitSeconds(attempt.getTimeLimitSeconds())
                .startedAt(attempt.getStartedAt())
                .retryWrongOfAttemptId(attempt.getRetryWrongOfAttemptId())
                .questions(playQuestions)
                .build();
    }

    private QuizAttemptResultResponse buildResultFromSnapshots(
            QuizAttempt attempt,
            List<QuestionOrderEntry> orderEntries,
            Map<String, QuizAttemptAnswer> answerMap) {
        List<QuizAttemptResultResponse.ReviewedQuestion> reviewedQuestions = new ArrayList<>();
        int wrongCount = 0;
        int skippedCount = 0;

        for (int index = 0; index < orderEntries.size(); index++) {
            QuestionOrderEntry entry = orderEntries.get(index);
            QuizAttemptAnswer ans = answerMap.get(entry.questionId());
            if (ans == null) {
                continue;
            }
            List<String> selectedIds = readStringList(ans.getSelectedOptionIdsJson());
            Set<String> selectedSet = new HashSet<>(selectedIds);
            List<OptionSnapshot> optionSnapshots = readOptionSnapshots(ans.getOptionsSnapshotJson());

            List<QuizAttemptResultResponse.ReviewedOption> reviewedOptions = optionSnapshots.stream()
                    .map(opt -> QuizAttemptResultResponse.ReviewedOption.builder()
                            .id(opt.id())
                            .content(opt.content())
                            .correct(opt.correct())
                            .selected(selectedSet.contains(opt.id()))
                            .build())
                    .toList();

            boolean isCorrect = Boolean.TRUE.equals(ans.getIsCorrect());
            boolean skipped = selectedIds.isEmpty();
            if (!isCorrect) {
                if (skipped) {
                    skippedCount += 1;
                } else {
                    wrongCount += 1;
                }
            }
            int earned = ans.getPointsEarned() != null ? ans.getPointsEarned() : 0;
            int questionPoints = entry.points() != null ? entry.points() : Math.max(earned, 1);

            reviewedQuestions.add(QuizAttemptResultResponse.ReviewedQuestion.builder()
                    .questionId(ans.getQuestionId())
                    .orderIndex(index)
                    .questionType(ans.getQuestionTypeSnapshot())
                    .content(ans.getQuestionContentSnapshot())
                    .imageUrl(QuizImageUrls.forUpload(ans.getImageUploadIdSnapshot()))
                    .imageAlt(ans.getImageAltSnapshot())
                    .points(questionPoints)
                    .pointsEarned(earned)
                    .isCorrect(isCorrect)
                    .skipped(skipped)
                    .explanation(ans.getExplanationSnapshot())
                    .selectedOptionIds(selectedIds)
                    .options(reviewedOptions)
                    .build());
        }

        Quiz quiz = attempt.getQuiz();
        Document source = quiz.getSourceDocument();
        DocumentVersion docVersion = source == null ? null
                : (source.getPublishedVersion() != null ? source.getPublishedVersion() : source.getLatestVersion());
        int percentage = attempt.getMaxScore() > 0
                ? (int) Math.round((attempt.getScore() * 100.0) / attempt.getMaxScore())
                : 0;

        return QuizAttemptResultResponse.builder()
                .attemptId(attempt.getId())
                .quizId(quiz.getId())
                .quizTitle(quiz.getTitle())
                .subjectId(quiz.getSubject().getId())
                .subjectCode(quiz.getSubject().getCode())
                .subjectName(quiz.getSubject().getName())
                .sourceDocumentId(source != null ? source.getId() : null)
                .sourceDocumentTitle(docVersion != null ? docVersion.getTitle() : null)
                .mode(attempt.getMode())
                .status(attempt.getStatus())
                .score(attempt.getScore())
                .maxScore(attempt.getMaxScore())
                .scoreOutOfTen(QuizAttemptSummaryResponse.calculateScoreOutOfTen(attempt.getScore(), attempt.getMaxScore()))
                .correctCount(attempt.getCorrectCount())
                .wrongCount(wrongCount)
                .skippedCount(skippedCount)
                .totalQuestions(attempt.getTotalQuestions())
                .percentage(percentage)
                .durationSeconds(attempt.getDurationSeconds())
                .startedAt(attempt.getStartedAt())
                .submittedAt(attempt.getSubmittedAt())
                .questions(reviewedQuestions)
                .build();
    }

    private void populateSnapshot(
            QuizAttemptAnswer answer,
            QuestionWithOptions target,
            List<String> orderedOptionIds) {
        QuizQuestion question = target.question();
        Map<String, QuizOption> optionMap = target.options().stream()
                .collect(Collectors.toMap(QuizOption::getId, Function.identity()));

        List<OptionSnapshot> snapshots = new ArrayList<>();
        for (String optId : orderedOptionIds) {
            QuizOption opt = optionMap.get(optId);
            if (opt != null) {
                snapshots.add(new OptionSnapshot(opt.getId(), opt.getContent(), opt.isCorrect()));
            }
        }
        // Append any option not in orderedOptionIds defensively
        Set<String> seen = snapshots.stream().map(OptionSnapshot::id).collect(Collectors.toSet());
        for (QuizOption opt : target.options()) {
            if (!seen.contains(opt.getId())) {
                snapshots.add(new OptionSnapshot(opt.getId(), opt.getContent(), opt.isCorrect()));
            }
        }

        answer.setQuestionContentSnapshot(question.getContent());
        answer.setQuestionTypeSnapshot(question.getQuestionType());
        answer.setExplanationSnapshot(question.getExplanation());
        answer.setImageUploadIdSnapshot(question.getImageUpload() != null ? question.getImageUpload().getId() : null);
        answer.setImageAltSnapshot(question.getImageAlt());
        answer.setOptionsSnapshotJson(support.writeJson(snapshots));
    }

    private QuestionWithOptions findQuestionInAttempt(QuizAttempt attempt, String questionId) {
        List<QuestionOrderEntry> orderEntries = support.readJson(attempt.getQuestionOrderJson(), ORDER_LIST_TYPE);
        boolean inAttempt = orderEntries.stream().anyMatch(entry -> entry.questionId().equals(questionId));
        if (!inAttempt) {
            throw new AppException(ErrorCode.QUIZ_INVALID_DATA);
        }
        return support.loadQuestionsWithOptions(attempt.getQuiz().getId()).stream()
                .filter(item -> item.question().getId().equals(questionId))
                .findFirst()
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_NOT_FOUND));
    }

    private List<String> sanitizeOptionIds(List<String> requestedIds, List<QuizOption> options) {
        if (requestedIds == null || requestedIds.isEmpty()) {
            return List.of();
        }
        Set<String> validIds = options.stream().map(QuizOption::getId).collect(Collectors.toSet());
        List<String> sanitized = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String rawId : requestedIds) {
            if (!StringUtils.hasText(rawId)) {
                continue;
            }
            String id = rawId.trim();
            if (!validIds.contains(id)) {
                throw new AppException(ErrorCode.QUIZ_INVALID_DATA);
            }
            if (seen.add(id)) {
                sanitized.add(id);
            }
        }
        return sanitized;
    }

    private List<String> readStringList(String json) {
        if (!StringUtils.hasText(json)) {
            return List.of();
        }
        return support.readJson(json, STRING_LIST_TYPE);
    }

    private List<OptionSnapshot> readOptionSnapshots(String json) {
        if (!StringUtils.hasText(json)) {
            return List.of();
        }
        return support.readJson(json, OPTION_SNAPSHOT_TYPE);
    }

    public record QuestionOrderEntry(String questionId, List<String> optionIds, Integer points) {}

    public record OptionSnapshot(String id, String content, boolean correct) {}
}
