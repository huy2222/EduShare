package org.example.edushare.feature.document.service;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.document.dto.request.DocumentModerationRequest;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentModeration;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.ModerationAction;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.dto.response.DocumentModerationPageResponse;
import org.example.edushare.feature.document.dto.response.DocumentModerationResponse;
import org.example.edushare.feature.document.dto.response.DocumentModerationStatsResponse;
import org.example.edushare.feature.document.dto.response.DocumentVersionResponse;
import org.example.edushare.feature.document.dto.response.MyDocumentHistoryResponse;
import org.example.edushare.feature.aimoderation.repository.AiModerationReportRepository;
import org.example.edushare.feature.aimoderation.entity.ModerationStatus;
import org.example.edushare.feature.document.repository.DocumentModerationRepository;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.feature.notification.service.NotificationService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.validation.annotation.Validated;

import java.util.List;
import java.util.ArrayList;
import java.util.Comparator;
import java.time.LocalDate;
import java.time.LocalDateTime;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

@Service
@Validated
@RequiredArgsConstructor
public class DocumentModerationService {

    private final DocumentRepository documentRepository;
    private final DocumentModerationRepository moderationRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final DocumentVersionRepository versionRepository;
    private final AiModerationReportRepository aiReportRepository;

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public DocumentModerationPageResponse listPending(Pageable pageable) {
        return DocumentModerationPageResponse.from(
                documentRepository.searchForAdministrationIncludingVersions(
                        null, null, DocumentVersionStatus.PENDING,
                        null, null, null, pageable));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public DocumentModerationPageResponse list(
            String search,
            DocumentStatus status,
            FileType fileType,
            String subjectId,
            LocalDateTime createdFrom,
            Pageable pageable) {
        return list(search, status,
                status == DocumentStatus.UNPUBLISHED ? DocumentVersionStatus.PENDING : null,
                fileType, subjectId, createdFrom, pageable);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public DocumentModerationPageResponse list(
            String search, DocumentStatus status, DocumentVersionStatus versionStatus,
            FileType fileType, String subjectId, LocalDateTime createdFrom, Pageable pageable) {
        return DocumentModerationPageResponse.from(documentRepository.searchForAdministrationIncludingVersions(
                trimToNull(search), status, versionStatus,
                fileType, trimToNull(subjectId), createdFrom, pageable));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public List<DocumentModerationResponse> export(
            String search,
            DocumentStatus status,
            FileType fileType,
            String subjectId,
            LocalDateTime createdFrom) {
        return export(search, status,
                status == DocumentStatus.UNPUBLISHED ? DocumentVersionStatus.PENDING : null,
                fileType, subjectId, createdFrom);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public List<DocumentModerationResponse> export(
            String search, DocumentStatus status, DocumentVersionStatus versionStatus,
            FileType fileType, String subjectId, LocalDateTime createdFrom) {
        return documentRepository.searchForAdministrationIncludingVersions(
                        trimToNull(search), status, versionStatus,
                        fileType, trimToNull(subjectId), createdFrom,
                        Pageable.unpaged(Sort.by(Sort.Direction.DESC, "createdAt")))
                .getContent().stream()
                .map(DocumentModerationResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public DocumentModerationStatsResponse stats() {
        LocalDateTime startOfToday = LocalDate.now().atStartOfDay();
        LocalDateTime startOfTomorrow = startOfToday.plusDays(1);
        return DocumentModerationStatsResponse.builder()
                .pending(documentRepository.countByLatestVersionStatusAndStatusNotIn(
                        DocumentVersionStatus.PENDING,
                        List.of(DocumentStatus.HIDDEN, DocumentStatus.DELETED, DocumentStatus.ARCHIVED)))
                .approved(documentRepository.countByStatusAndLatestVersionStatus(
                        DocumentStatus.PUBLISHED, DocumentVersionStatus.APPROVED))
                .hidden(documentRepository.countByStatus(DocumentStatus.HIDDEN))
                .rejected(documentRepository.countByLatestVersionStatusAndStatusNotIn(
                        DocumentVersionStatus.REJECTED,
                        List.of(DocumentStatus.HIDDEN, DocumentStatus.DELETED, DocumentStatus.ARCHIVED)))
                .approvedToday(moderationRepository
                        .countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                                ModerationAction.APPROVED, startOfToday, startOfTomorrow))
                .rejectedToday(moderationRepository
                        .countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                                ModerationAction.REJECTED, startOfToday, startOfTomorrow))
                .total(documentRepository.countByStatusNot(DocumentStatus.DELETED))
                .build();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public DocumentModerationResponse detail(String documentId) {
        return DocumentModerationResponse.from(documentRepository.findDetailedById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND)));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public Document document(String documentId) {
        return documentRepository.findById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public DocumentVersion latestVersion(String documentId) {
        return versionRepository.findTopByDocumentIdOrderByVersionNumberDesc(documentId).orElse(null);
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.documentAction(#request.action)")
    public DocumentModeration moderate(String documentId, @Valid DocumentModerationRequest request) {
        Document document = documentRepository.findById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));

        DocumentVersion version = document.getLatestVersion();
        if (version == null) {
            version = versionRepository.findTopByDocumentIdOrderByVersionNumberDesc(documentId).orElse(null);
        }

        String reason = trimToNull(request.getReason());
        if (document.getStatus() == DocumentStatus.DELETED) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        if (request.getAction() == ModerationAction.RESTORED) {
            if (document.getStatus() != DocumentStatus.HIDDEN || document.getPublishedVersion() == null) {
                throw new AppException(ErrorCode.INVALID_REQUEST);
            }
            version = document.getPublishedVersion();
        } else if (document.getStatus() == DocumentStatus.HIDDEN) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        } else if (request.getAction() == ModerationAction.HIDDEN) {
            if (document.getStatus() != DocumentStatus.PUBLISHED) {
                throw new AppException(ErrorCode.INVALID_REQUEST);
            }
        } else if (version != null && version.getStatus() != DocumentVersionStatus.PENDING) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        } else if (version == null && document.getStatus() != DocumentStatus.UNPUBLISHED) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        if (request.getAction() == ModerationAction.APPROVED
                && (version == null ? document.getScanStatus() : version.getScanStatus()) != ScanStatus.CLEAN) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_CLEAN);
        }
        if (request.getAction() != ModerationAction.APPROVED && reason == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }

        if (version != null) {
            if (request.getAction() == ModerationAction.HIDDEN) {
                document.setStatus(DocumentStatus.HIDDEN);
            } else if (request.getAction() == ModerationAction.RESTORED) {
                document.setStatus(DocumentStatus.PUBLISHED);
            } else {
                version.setStatus(toVersionStatus(request.getAction()));
                version.setRejectionReason(request.getAction() == ModerationAction.REJECTED ? reason : null);
                version.setReviewedBy(getCurrentUser());
                version.setReviewedAt(LocalDateTime.now());
                versionRepository.save(version);
            }
            if (request.getAction() == ModerationAction.APPROVED) {
                document.setPublishedVersion(version);
                document.setLatestVersion(version);
                document.setStatus(DocumentStatus.PUBLISHED);
            } else if (request.getAction() == ModerationAction.REJECTED
                    && document.getPublishedVersion() == null) {
                document.setStatus(DocumentStatus.UNPUBLISHED);
            }
        } else {
            document.setStatus(toDocumentStatus(request.getAction()));
        }

        DocumentModeration moderation = DocumentModeration.builder()
                .document(document)
                .version(version)
                .moderator(getCurrentUser())
                .action(request.getAction())
                .reason(reason)
                .build();

        DocumentModeration saved = moderationRepository.save(moderation);
        if (request.getAction() == ModerationAction.APPROVED
                || request.getAction() == ModerationAction.REJECTED) {
            notificationService.notifyModerationResult(
                    document, request.getAction() == ModerationAction.APPROVED, reason);
        } else if (request.getAction() == ModerationAction.HIDDEN
                || request.getAction() == ModerationAction.RESTORED) {
            notificationService.notifyDocumentVisibility(
                    document, request.getAction() == ModerationAction.HIDDEN, reason);
        }
        return saved;
    }

    /**
     * Approves the version attached to an approved post. The caller owns the
     * surrounding transaction so the post and every attached document are
     * published atomically.
     */
    public void approveAttachedDocument(Document document, User moderator) {
        if (document == null || document.getStatus() == DocumentStatus.DELETED) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }

        DocumentVersion version = document.getLatestVersion();
        if (version == null) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        if (document.getStatus() == DocumentStatus.PUBLISHED
                && document.getPublishedVersion() != null
                && document.getPublishedVersion().getId().equals(version.getId())
                && version.getStatus() == DocumentVersionStatus.APPROVED) {
            return;
        }
        if (version.getScanStatus() != ScanStatus.CLEAN) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_CLEAN);
        }
        if (version.getStatus() != DocumentVersionStatus.PENDING
                || document.getStatus() == DocumentStatus.HIDDEN) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }

        LocalDateTime reviewedAt = LocalDateTime.now();
        version.setStatus(DocumentVersionStatus.APPROVED);
        version.setRejectionReason(null);
        version.setReviewedBy(moderator);
        version.setReviewedAt(reviewedAt);
        document.setPublishedVersion(version);
        document.setLatestVersion(version);
        document.setStatus(DocumentStatus.PUBLISHED);
        versionRepository.save(version);
        documentRepository.save(document);
        moderationRepository.save(DocumentModeration.builder()
                .document(document)
                .version(version)
                .moderator(moderator)
                .action(ModerationAction.APPROVED)
                .build());
        notificationService.notifyModerationResult(document, true, null);
    }

    /** Rejects only the still-pending version attached to a post in the caller's transaction. */
    public void rejectAttachedDocument(Document document, String expectedVersionId, User moderator, String reason) {
        if (document == null || document.getLatestVersion() == null
                || !document.getLatestVersion().getId().equals(expectedVersionId)
                || document.getLatestVersion().getStatus() != DocumentVersionStatus.PENDING
                || document.getStatus() == DocumentStatus.HIDDEN
                || document.getStatus() == DocumentStatus.DELETED
                || !StringUtils.hasText(reason)) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        DocumentVersion version = document.getLatestVersion();
        version.setStatus(DocumentVersionStatus.REJECTED);
        version.setRejectionReason(reason.trim());
        version.setReviewedBy(moderator);
        version.setReviewedAt(LocalDateTime.now());
        if (document.getPublishedVersion() == null) document.setStatus(DocumentStatus.UNPUBLISHED);
        versionRepository.save(version);
        documentRepository.save(document);
        moderationRepository.save(DocumentModeration.builder()
                .document(document).version(version).moderator(moderator)
                .action(ModerationAction.REJECTED).reason(reason.trim()).build());
        notificationService.notifyModerationResult(document, false, reason.trim());
    }

    private DocumentVersionStatus toVersionStatus(ModerationAction action) {
        return switch (action) {
            case APPROVED -> DocumentVersionStatus.APPROVED;
            case REJECTED -> DocumentVersionStatus.REJECTED;
            case HIDDEN, RESTORED -> throw new IllegalArgumentException("Visibility is a document lifecycle action");
        };
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public List<DocumentModeration> getHistory(String documentId) {
        if (!documentRepository.existsById(documentId)) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        return moderationRepository.findAllByDocumentIdOrderByCreatedAtDesc(documentId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public List<DocumentVersionResponse> versions(String documentId) {
        if (!documentRepository.existsById(documentId)) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        return versionRepository.findAllByDocumentIdOrderByVersionNumberDesc(documentId).stream()
                .map(DocumentVersionResponse::from).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public List<MyDocumentHistoryResponse> activity(String documentId) {
        Document document = documentRepository.findById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
        List<MyDocumentHistoryResponse> activity = new ArrayList<>();
        activity.add(MyDocumentHistoryResponse.builder()
                .id(documentId + ":uploaded").action("UPLOADED")
                .moderatorName(document.getUploader().getProfile() == null ? document.getUploader().getEmail()
                        : document.getUploader().getProfile().getFullName())
                .createdAt(document.getCreatedAt()).build());
        for (DocumentVersion version : versionRepository.findAllByDocumentIdOrderByVersionNumberDesc(documentId)) {
            if (version.getVersionNumber() != null && version.getVersionNumber() > 1) {
                activity.add(MyDocumentHistoryResponse.builder()
                        .id(version.getId() + ":updated").action("UPDATED")
                        .moderatorName("Người tải lên").createdAt(version.getCreatedAt()).build());
            }
            if (version.getReviewSubmittedAt() != null) {
                activity.add(MyDocumentHistoryResponse.builder()
                        .id(version.getId() + ":submitted").action("PENDING_REVIEW")
                        .moderatorName("Người tải lên").createdAt(version.getReviewSubmittedAt()).build());
            }
            aiReportRepository.findByDocumentVersionIdOrderByCreatedAtDesc(version.getId()).stream()
                    .filter(report -> report.getStatus() == ModerationStatus.COMPLETED
                            || report.getStatus() == ModerationStatus.PARTIAL)
                    .forEach(report -> activity.add(MyDocumentHistoryResponse.builder()
                            .id(report.getId()).action("AI_ANALYZED")
                            .reason(report.getSummary()).moderatorName("AI · "
                                    + (report.getModelUsed() == null ? report.getModel() : report.getModelUsed()))
                            .createdAt(report.getUpdatedAt()).build()));
        }
        activity.addAll(moderationRepository.findAllByDocumentIdOrderByCreatedAtDesc(documentId).stream()
                .map(MyDocumentHistoryResponse::from).toList());
        activity.sort(Comparator.comparing(MyDocumentHistoryResponse::getCreatedAt,
                Comparator.nullsLast(Comparator.reverseOrder())));
        return activity;
    }

    private DocumentStatus toDocumentStatus(ModerationAction action) {
        return switch (action) {
            case APPROVED -> DocumentStatus.PUBLISHED;
            case REJECTED -> DocumentStatus.UNPUBLISHED;
            case HIDDEN -> DocumentStatus.HIDDEN;
            case RESTORED -> DocumentStatus.PUBLISHED;
        };
    }

    private User getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }

    private String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
