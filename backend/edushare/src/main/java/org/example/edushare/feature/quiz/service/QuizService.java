package org.example.edushare.feature.quiz.service;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.academic.repository.SubjectRepository;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.notification.service.NotificationService;
import org.example.edushare.feature.quiz.dto.request.QuizOptionRequest;
import org.example.edushare.feature.quiz.dto.request.QuizQuestionRequest;
import org.example.edushare.feature.quiz.dto.request.SaveQuizRequest;
import org.example.edushare.feature.quiz.dto.response.AdminQuizItemResponse;
import org.example.edushare.feature.quiz.dto.response.AdminQuizPageResponse;
import org.example.edushare.feature.quiz.dto.response.AdminQuizStatsResponse;
import org.example.edushare.feature.quiz.dto.response.QuizDetailResponse;
import org.example.edushare.feature.quiz.dto.response.QuizEditorResponse;
import org.example.edushare.feature.quiz.dto.response.QuizImageUploadResponse;
import org.example.edushare.feature.quiz.dto.response.QuizPageResponse;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizAttempt;
import org.example.edushare.feature.quiz.entity.QuizDifficulty;
import org.example.edushare.feature.quiz.entity.QuizImageUpload;
import org.example.edushare.feature.quiz.entity.QuizImageUploadStatus;
import org.example.edushare.feature.quiz.entity.QuizOption;
import org.example.edushare.feature.quiz.entity.QuizQuestion;
import org.example.edushare.feature.quiz.entity.QuizQuestionType;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;
import org.example.edushare.feature.quiz.repository.QuizAttemptRepository;
import org.example.edushare.feature.quiz.repository.QuizImageUploadRepository;
import org.example.edushare.feature.quiz.repository.QuizOptionRepository;
import org.example.edushare.feature.quiz.repository.QuizQuestionRepository;
import org.example.edushare.feature.quiz.repository.QuizRepository;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.entity.ReportTargetType;
import org.example.edushare.feature.report.repository.ContentReportRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class QuizService {

    private static final long MAX_IMAGE_SIZE = 5L * 1024 * 1024;
    private static final int MAX_QUESTIONS = 100;
    private static final int MIN_CHOICE_OPTIONS = 2;
    private static final int MAX_CHOICE_OPTIONS = 6;
    private static final Set<String> IMAGE_CONTENT_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

    private final QuizSupport support;
    private final QuizRepository quizRepository;
    private final QuizQuestionRepository questionRepository;
    private final QuizOptionRepository optionRepository;
    private final QuizImageUploadRepository imageUploadRepository;
    private final QuizAttemptRepository attemptRepository;
    private final SubjectRepository subjectRepository;
    private final DocumentRepository documentRepository;
    private final ContentReportRepository contentReportRepository;
    private final R2StorageService storageService;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public QuizPageResponse browse(
            String query,
            String facultyId,
            String majorId,
            String subjectId,
            String sourceDocumentId,
            QuizDifficulty difficulty,
            String sort,
            int page,
            int size) {
        support.currentUser();
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 30);
        String search = StringUtils.hasText(query) ? query.trim().toLowerCase() : "";
        Sort sortSpec = "popular".equalsIgnoreCase(sort)
                ? Sort.by(Sort.Order.desc("attemptCount"), Sort.Order.desc("publishedAt"), Sort.Order.desc("createdAt"))
                : Sort.by(Sort.Order.desc("publishedAt"), Sort.Order.desc("createdAt"));
        Pageable pageable = PageRequest.of(safePage, safeSize, sortSpec);
        Page<Quiz> result = quizRepository.browsePublished(
                QuizStatus.PUBLISHED,
                QuizVisibility.PUBLIC,
                search,
                trimToNull(facultyId),
                trimToNull(majorId),
                trimToNull(subjectId),
                trimToNull(sourceDocumentId),
                difficulty,
                pageable);
        return QuizPageResponse.from(result);
    }

    @Transactional(readOnly = true)
    public QuizPageResponse mine(QuizStatus status, String query, int page, int size) {
        User owner = support.currentUser();
        if (status == QuizStatus.DELETED) {
            throw new AppException(ErrorCode.QUIZ_INVALID_DATA);
        }
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        String search = StringUtils.hasText(query) ? query.trim().toLowerCase() : "";
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Order.desc("updatedAt")));
        return QuizPageResponse.from(quizRepository.findMine(
                owner.getId(), QuizStatus.DELETED, status, search, pageable));
    }

    @Transactional(readOnly = true)
    public QuizDetailResponse getDetail(String quizId) {
        User viewer = support.currentUser();
        Quiz quiz = support.findReadableQuiz(quizId, viewer);
        boolean isOwner = quiz.getCreator().getId().equals(viewer.getId());
        boolean reported = !isOwner && contentReportRepository
                .existsByReporterIdAndTargetTypeAndTargetIdAndStatusIn(
                        viewer.getId(), ReportTargetType.QUIZ, quiz.getId(), ReportStatus.OPEN_STATUSES);
        List<QuizAttempt> recent = attemptRepository.findTop5ByUserIdAndQuizIdOrderByStartedAtDesc(viewer.getId(), quizId);
        return QuizDetailResponse.from(quiz, isOwner, reported, recent);
    }

    @Transactional(readOnly = true)
    public QuizEditorResponse getForEdit(String quizId) {
        User owner = support.currentUser();
        Quiz quiz = support.findOwnedQuiz(quizId, owner);
        if (quiz.getStatus() == QuizStatus.HIDDEN) {
            throw new AppException(ErrorCode.QUIZ_HIDDEN_BY_MODERATOR);
        }
        List<QuizEditorResponse.QuestionItem> items = support.loadQuestionsWithOptions(quizId).stream()
                .map(entry -> QuizEditorResponse.QuestionItem.from(entry.question(), entry.options()))
                .toList();
        return QuizEditorResponse.from(quiz, items);
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.hasUserRight('QUIZ_CREATE')")
    public QuizEditorResponse create(SaveQuizRequest request) {
        User creator = support.currentUser();
        List<QuizQuestionRequest> questions = request.getQuestions() == null ? List.of() : request.getQuestions();
        validateQuizPayload(request, questions);

        Subject subject = subjectRepository.findByIdAndActiveTrue(request.getSubjectId().trim())
                .orElseThrow(() -> new AppException(ErrorCode.SUBJECT_NOT_FOUND));
        Document sourceDocument = resolveSourceDocument(request.getSourceDocumentId(), creator);

        Map<String, QuizImageUpload> resolvedUploads = resolveQuestionUploads(questions, creator, Set.of());
        LocalDateTime now = LocalDateTime.now();
        Quiz quiz = quizRepository.saveAndFlush(Quiz.builder()
                .creator(creator)
                .subject(subject)
                .sourceDocument(sourceDocument)
                .title(request.getTitle().trim())
                .description(trimToNull(request.getDescription()))
                .difficulty(request.getDifficulty())
                .visibility(request.getVisibility())
                .status(request.isPublish() ? QuizStatus.PUBLISHED : QuizStatus.DRAFT)
                .timeLimitSeconds(request.getTimeLimitSeconds())
                .shuffleQuestions(request.isShuffleQuestions())
                .shuffleOptions(request.isShuffleOptions())
                .questionCount(questions.size())
                .publishedAt(request.isPublish() ? now : null)
                .build());

        List<QuizEditorResponse.QuestionItem> savedQuestions = persistQuestions(quiz, questions, resolvedUploads);
        return QuizEditorResponse.from(quiz, savedQuestions);
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.hasUserRight('QUIZ_CREATE')")
    public QuizEditorResponse update(String quizId, SaveQuizRequest request) {
        User owner = support.currentUser();
        Quiz quiz = support.findOwnedQuiz(quizId, owner);
        if (quiz.getStatus() == QuizStatus.HIDDEN) {
            throw new AppException(ErrorCode.QUIZ_HIDDEN_BY_MODERATOR);
        }
        List<QuizQuestionRequest> questions = request.getQuestions() == null ? List.of() : request.getQuestions();
        validateQuizPayload(request, questions);

        Subject subject = subjectRepository.findByIdAndActiveTrue(request.getSubjectId().trim())
                .orElseThrow(() -> new AppException(ErrorCode.SUBJECT_NOT_FOUND));
        Document sourceDocument = resolveSourceDocument(request.getSourceDocumentId(), owner);

        List<QuizQuestion> existingQuestions = questionRepository.findAllByQuizId(quiz.getId());
        Set<String> existingUploadIds = existingQuestions.stream()
                .map(QuizQuestion::getImageUpload)
                .filter(Objects::nonNull)
                .map(QuizImageUpload::getId)
                .collect(Collectors.toSet());

        Map<String, QuizImageUpload> resolvedUploads = resolveQuestionUploads(questions, owner, existingUploadIds);

        if (!existingQuestions.isEmpty()) {
            List<String> existingQuestionIds = existingQuestions.stream().map(QuizQuestion::getId).toList();
            List<QuizOption> existingOptions = optionRepository.findAllByQuestionIdInOrderByOrderIndexAsc(existingQuestionIds);
            optionRepository.deleteAll(existingOptions);
            existingQuestions.forEach(q -> q.getOptions().clear());
            questionRepository.deleteAll(existingQuestions);
            questionRepository.flush();
        }

        quiz.setSubject(subject);
        quiz.setSourceDocument(sourceDocument);
        quiz.setTitle(request.getTitle().trim());
        quiz.setDescription(trimToNull(request.getDescription()));
        quiz.setDifficulty(request.getDifficulty());
        quiz.setVisibility(request.getVisibility());
        quiz.setTimeLimitSeconds(request.getTimeLimitSeconds());
        quiz.setShuffleQuestions(request.isShuffleQuestions());
        quiz.setShuffleOptions(request.isShuffleOptions());
        quiz.setQuestionCount(questions.size());
        if (request.isPublish()) {
            quiz.setStatus(QuizStatus.PUBLISHED);
            if (quiz.getPublishedAt() == null) {
                quiz.setPublishedAt(LocalDateTime.now());
            }
        } else {
            quiz.setStatus(QuizStatus.DRAFT);
        }
        quizRepository.saveAndFlush(quiz);

        List<QuizEditorResponse.QuestionItem> savedQuestions = persistQuestions(quiz, questions, resolvedUploads);
        return QuizEditorResponse.from(quiz, savedQuestions);
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.hasUserRight('QUIZ_CREATE')")
    public void delete(String quizId) {
        User owner = support.currentUser();
        Quiz quiz = support.findOwnedQuiz(quizId, owner);
        quiz.setStatus(QuizStatus.DELETED);
        quizRepository.save(quiz);
    }

    @Transactional(readOnly = true)
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('QUIZ_HIDE')")
    public AdminQuizPageResponse adminList(String search, QuizStatus status, String subjectId, int page, int size) {
        if (status == QuizStatus.DELETED) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<AdminQuizItemResponse> result = quizRepository.searchForAdministration(
                QuizStatus.DELETED,
                trimToNull(search),
                status,
                trimToNull(subjectId),
                pageable
        ).map(AdminQuizItemResponse::from);
        return AdminQuizPageResponse.from(result);
    }

    @Transactional(readOnly = true)
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('QUIZ_HIDE')")
    public AdminQuizStatsResponse adminStats() {
        return new AdminQuizStatsResponse(
                quizRepository.countByStatusNot(QuizStatus.DELETED),
                quizRepository.countByStatus(QuizStatus.PUBLISHED),
                quizRepository.countByStatus(QuizStatus.HIDDEN),
                quizRepository.countByStatus(QuizStatus.DRAFT)
        );
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('QUIZ_HIDE')")
    public void setVisibility(String quizId, boolean hidden) {
        setVisibility(quizId, hidden, null);
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('QUIZ_HIDE')")
    public void setVisibility(String quizId, boolean hidden, String rawReason) {
        Quiz quiz = quizRepository.findDetailedById(quizId, QuizStatus.DELETED)
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_NOT_FOUND));
        User moderator = support.currentUser();
        String reason = trimToNull(rawReason);
        if (hidden) {
            if (quiz.getStatus() == QuizStatus.HIDDEN) {
                return;
            }
            quiz.hide(moderator, reason);
        } else {
            if (quiz.getStatus() != QuizStatus.HIDDEN) {
                return;
            }
            quiz.restore();
        }
        quizRepository.save(quiz);
        notificationService.notifyQuizVisibility(quiz, hidden, reason);
    }

    @Transactional
    public QuizImageUploadResponse uploadImage(MultipartFile file) throws IOException {
        User owner = support.currentUser();
        validateImageFile(file);
        String objectKey = storageService.uploadQuizImage(file);
        try {
            String originalName = StringUtils.hasText(file.getOriginalFilename()) ? file.getOriginalFilename() : "quiz-image";
            String contentType = file.getContentType().toLowerCase();
            QuizImageUpload upload = imageUploadRepository.save(QuizImageUpload.builder()
                    .owner(owner)
                    .objectKey(objectKey)
                    .originalName(originalName)
                    .contentType(contentType)
                    .expiresAt(LocalDateTime.now().plusHours(4))
                    .build());
            return QuizImageUploadResponse.from(upload);
        } catch (RuntimeException exception) {
            try {
                storageService.delete(objectKey);
            } catch (RuntimeException cleanupException) {
                exception.addSuppressed(cleanupException);
            }
            throw exception;
        }
    }

    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> previewImage(String uploadReference) {
        User viewer = support.currentUser();
        QuizImageUpload upload = imageUploadRepository.findById(uploadReference)
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_IMAGE_UPLOAD_INVALID));

        boolean isOwner = upload.getOwner().getId().equals(viewer.getId());
        boolean isAdminOrModerator = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(authority -> Set.of(
                        "ROLE_ADMIN",
                        "QUIZ_HIDE",
                        "REPORT_VIEW",
                        "REPORT_REVIEW",
                        "REPORT_RESOLVE").contains(authority.getAuthority()));
        boolean attachedToPublicQuiz = questionRepository.existsAttachedToPublicPublishedQuiz(
                upload.getId(), QuizStatus.PUBLISHED, QuizVisibility.PUBLIC);

        if (!isOwner && !isAdminOrModerator && !attachedToPublicQuiz) {
            throw new AppException(ErrorCode.QUIZ_FORBIDDEN);
        }

        var bytes = storageService.getQuizImageBytes(upload.getObjectKey());
        MediaType contentType = MediaType.parseMediaType(
                StringUtils.hasText(upload.getContentType())
                        ? upload.getContentType()
                        : MediaType.APPLICATION_OCTET_STREAM_VALUE);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePrivate())
                .contentType(contentType)
                .body(bytes.asByteArray());
    }

    private List<QuizEditorResponse.QuestionItem> persistQuestions(
            Quiz quiz,
            List<QuizQuestionRequest> requests,
            Map<String, QuizImageUpload> resolvedUploads) {
        List<QuizEditorResponse.QuestionItem> result = new ArrayList<>();
        for (int qIndex = 0; qIndex < requests.size(); qIndex++) {
            QuizQuestionRequest qReq = requests.get(qIndex);
            QuizImageUpload upload = StringUtils.hasText(qReq.getImageUploadId())
                    ? resolvedUploads.get(qReq.getImageUploadId().trim())
                    : null;
            if (upload != null && upload.getStatus() == QuizImageUploadStatus.READY) {
                upload.setStatus(QuizImageUploadStatus.CONSUMED);
            }

            QuizQuestion question = questionRepository.save(QuizQuestion.builder()
                    .quiz(quiz)
                    .orderIndex(qIndex)
                    .questionType(qReq.getQuestionType())
                    .content(qReq.getContent().trim())
                    .explanation(trimToNull(qReq.getExplanation()))
                    .imageUpload(upload)
                    .imageAlt(upload == null ? null : trimToNull(qReq.getImageAlt()))
                    .points(qReq.getPoints() == null ? 1 : qReq.getPoints())
                    .build());

            List<QuizOption> savedOptions = new ArrayList<>();
            List<QuizOptionRequest> optRequests = qReq.getOptions();
            for (int oIndex = 0; oIndex < optRequests.size(); oIndex++) {
                QuizOptionRequest oReq = optRequests.get(oIndex);
                QuizOption option = optionRepository.save(QuizOption.builder()
                        .question(question)
                        .orderIndex(oIndex)
                        .content(oReq.getContent().trim())
                        .correct(oReq.isCorrect())
                        .build());
                savedOptions.add(option);
                question.getOptions().add(option);
            }
            result.add(QuizEditorResponse.QuestionItem.from(question, savedOptions));
        }
        return result;
    }

    private Map<String, QuizImageUpload> resolveQuestionUploads(
            List<QuizQuestionRequest> questions,
            User owner,
            Set<String> existingUploadIds) {
        Map<String, QuizImageUpload> resolved = new HashMap<>();
        LocalDateTime now = LocalDateTime.now();
        for (QuizQuestionRequest qReq : questions) {
            String uploadId = trimToNull(qReq.getImageUploadId());
            if (uploadId == null || resolved.containsKey(uploadId)) {
                continue;
            }
            QuizImageUpload upload;
            if (existingUploadIds.contains(uploadId)) {
                upload = imageUploadRepository.findById(uploadId)
                        .orElseThrow(() -> new AppException(ErrorCode.QUIZ_IMAGE_UPLOAD_INVALID));
            } else {
                upload = imageUploadRepository
                        .findByIdAndOwnerIdAndStatus(uploadId, owner.getId(), QuizImageUploadStatus.READY)
                        .filter(item -> item.getExpiresAt().isAfter(now))
                        .orElseThrow(() -> new AppException(ErrorCode.QUIZ_IMAGE_UPLOAD_INVALID));
            }
            resolved.put(uploadId, upload);
        }
        return resolved;
    }

    private Document resolveSourceDocument(String sourceDocumentId, User creator) {
        String id = trimToNull(sourceDocumentId);
        if (id == null) {
            return null;
        }
        Document document = documentRepository.findById(id)
                .orElseThrow(() -> new AppException(ErrorCode.QUIZ_DOCUMENT_NOT_LINKABLE));
        if (document.getStatus() == DocumentStatus.DELETED || document.getLatestVersion() == null) {
            throw new AppException(ErrorCode.QUIZ_DOCUMENT_NOT_LINKABLE);
        }
        boolean isOwner = document.getUploader().getId().equals(creator.getId());
        boolean isPublished = document.getStatus() == DocumentStatus.PUBLISHED && document.getPublishedVersion() != null;
        if (!isOwner && !isPublished) {
            throw new AppException(ErrorCode.QUIZ_DOCUMENT_NOT_LINKABLE);
        }
        ScanStatus scanStatus = document.getLatestVersion().getScanStatus();
        if (scanStatus == ScanStatus.INFECTED || scanStatus == ScanStatus.FAILED) {
            throw new AppException(ErrorCode.QUIZ_DOCUMENT_NOT_LINKABLE);
        }
        return document;
    }

    private void validateQuizPayload(SaveQuizRequest request, List<QuizQuestionRequest> questions) {
        if (request.isPublish() && questions.isEmpty()) {
            throw new AppException(ErrorCode.QUIZ_EMPTY_QUESTIONS);
        }
        if (questions.size() > MAX_QUESTIONS) {
            throw new AppException(ErrorCode.QUIZ_QUESTION_INVALID);
        }
        for (QuizQuestionRequest q : questions) {
            List<QuizOptionRequest> options = q.getOptions();
            if (options == null) {
                throw new AppException(ErrorCode.QUIZ_QUESTION_INVALID);
            }
            long correctCount = options.stream().filter(QuizOptionRequest::isCorrect).count();
            if (q.getQuestionType() == QuizQuestionType.TRUE_FALSE) {
                if (options.size() != 2 || correctCount != 1) {
                    throw new AppException(ErrorCode.QUIZ_QUESTION_INVALID);
                }
            } else if (q.getQuestionType() == QuizQuestionType.SINGLE_CHOICE) {
                if (options.size() < MIN_CHOICE_OPTIONS || options.size() > MAX_CHOICE_OPTIONS || correctCount != 1) {
                    throw new AppException(ErrorCode.QUIZ_QUESTION_INVALID);
                }
            } else if (q.getQuestionType() == QuizQuestionType.MULTIPLE_CHOICE) {
                if (options.size() < MIN_CHOICE_OPTIONS || options.size() > MAX_CHOICE_OPTIONS || correctCount < 1) {
                    throw new AppException(ErrorCode.QUIZ_QUESTION_INVALID);
                }
            }
        }
    }

    private void validateImageFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.QUIZ_IMAGE_INVALID);
        }
        if (file.getSize() > MAX_IMAGE_SIZE) {
            throw new AppException(ErrorCode.QUIZ_IMAGE_TOO_LARGE);
        }
        String contentType = file.getContentType() == null ? "" : file.getContentType().toLowerCase();
        if (!IMAGE_CONTENT_TYPES.contains(contentType)) {
            throw new AppException(ErrorCode.QUIZ_IMAGE_INVALID);
        }
        try {
            byte[] bytes = file.getBytes();
            if ("image/webp".equals(contentType)) {
                if (!isValidWebp(bytes)) {
                    throw new AppException(ErrorCode.QUIZ_IMAGE_INVALID);
                }
                return;
            }
            var image = ImageIO.read(new ByteArrayInputStream(bytes));
            if (image == null || image.getWidth() <= 0 || image.getHeight() <= 0) {
                throw new AppException(ErrorCode.QUIZ_IMAGE_INVALID);
            }
        } catch (IOException exception) {
            throw new AppException(ErrorCode.QUIZ_IMAGE_INVALID);
        }
    }

    private boolean isValidWebp(byte[] bytes) {
        return bytes.length >= 12
                && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P';
    }

    private String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
