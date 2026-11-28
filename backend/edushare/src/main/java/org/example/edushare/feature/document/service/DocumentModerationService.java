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
import java.util.UUID;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.springframework.data.domain.Page;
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

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE')")
    public DocumentModerationPageResponse listPending(Pageable pageable) {
        return DocumentModerationPageResponse.from(
                documentRepository.searchForAdministrationIncludingVersions(
                        null, DocumentStatus.PENDING, DocumentVersionStatus.PENDING_REVIEW,
                        null, null, null, pageable));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE')")
    public DocumentModerationPageResponse list(
            String search,
            DocumentStatus status,
            FileType fileType,
            String subjectId,
            LocalDateTime createdFrom,
            Pageable pageable) {
        return DocumentModerationPageResponse.from(documentRepository.searchForAdministrationIncludingVersions(
                trimToNull(search), status,
                status == DocumentStatus.PENDING ? DocumentVersionStatus.PENDING_REVIEW : null,
                fileType, trimToNull(subjectId), createdFrom, pageable));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE')")
    public List<DocumentModerationResponse> export(
            String search,
            DocumentStatus status,
            FileType fileType,
            String subjectId,
            LocalDateTime createdFrom) {
        return documentRepository.searchForAdministrationIncludingVersions(
                        trimToNull(search), status,
                        status == DocumentStatus.PENDING ? DocumentVersionStatus.PENDING_REVIEW : null,
                        fileType, trimToNull(subjectId), createdFrom,
                        Pageable.unpaged(Sort.by(Sort.Direction.DESC, "createdAt")))
                .getContent().stream()
                .map(DocumentModerationResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE')")
    public DocumentModerationStatsResponse stats() {
        LocalDateTime startOfToday = LocalDate.now().atStartOfDay();
        LocalDateTime startOfTomorrow = startOfToday.plusDays(1);
        return DocumentModerationStatsResponse.builder()
                .pending(versionRepository.countByStatus(DocumentVersionStatus.PENDING_REVIEW)
                        + documentRepository.countByLatestVersionIsNullAndStatus(DocumentStatus.PENDING))
                .approved(documentRepository.countByStatus(DocumentStatus.APPROVED))
                .rejected(documentRepository.countByStatus(DocumentStatus.REJECTED))
                .approvedToday(moderationRepository
                        .countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                                ModerationAction.APPROVED, startOfToday, startOfTomorrow))
                .rejectedToday(moderationRepository
                        .countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                                ModerationAction.REJECTED, startOfToday, startOfTomorrow))
                .total(documentRepository.count())
                .build();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE')")
    public DocumentModerationResponse detail(UUID documentId) {
        return DocumentModerationResponse.from(documentRepository.findDetailedById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND)));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE')")
    public Document document(UUID documentId) {
        return documentRepository.findById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE')")
    public DocumentVersion latestVersion(UUID documentId) {
        return versionRepository.findTopByDocumentIdOrderByVersionNumberDesc(documentId).orElse(null);
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.documentAction(#request.action)")
    public DocumentModeration moderate(UUID documentId, @Valid DocumentModerationRequest request) {
        Document document = documentRepository.findById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));

        DocumentVersion version = document.getLatestVersion();
        if (version == null) {
            version = versionRepository.findTopByDocumentIdOrderByVersionNumberDesc(documentId).orElse(null);
        }

        String reason = trimToNull(request.getReason());
        if (request.getAction() == ModerationAction.APPROVED
                && (version == null ? document.getScanStatus() : version.getScanStatus()) != ScanStatus.CLEAN) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_CLEAN);
        }
        if (request.getAction() != ModerationAction.APPROVED && reason == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }

        if (version != null) {
            version.setStatus(toVersionStatus(request.getAction()));
            version.setRejectionReason(request.getAction() == ModerationAction.REJECTED ? reason : null);
            version.setReviewedBy(getCurrentUser());
            version.setReviewedAt(LocalDateTime.now());
            versionRepository.save(version);
            if (request.getAction() == ModerationAction.APPROVED) {
                document.setPublishedVersion(version);
                document.setLatestVersion(version);
                syncLegacyDocument(document, version);
            } else if (request.getAction() == ModerationAction.REJECTED
                    && document.getPublishedVersion() == null) {
                syncLegacyDocument(document, version);
            } else if (request.getAction() == ModerationAction.HIDDEN) {
                document.setStatus(DocumentStatus.DELETED);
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
        }
        return saved;
    }

    private DocumentVersionStatus toVersionStatus(ModerationAction action) {
        return switch (action) {
            case APPROVED -> DocumentVersionStatus.APPROVED;
            case REJECTED -> DocumentVersionStatus.REJECTED;
            case HIDDEN -> DocumentVersionStatus.HIDDEN;
        };
    }

    private void syncLegacyDocument(Document document, DocumentVersion version) {
        document.setTitle(version.getTitle());
        document.setDescription(version.getDescription());
        document.setFileUrl(version.getFileUrl());
        document.setFileName(version.getFileName());
        document.setFileSize(version.getFileSize());
        document.setFileType(version.getFileType());
        document.setDocumentType(version.getDocumentType());
        document.setSemester(version.getSemester());
        document.setAcademicYear(version.getAcademicYear());
        document.setStatus(version.getStatus() == DocumentVersionStatus.APPROVED
                ? DocumentStatus.APPROVED
                : version.getStatus() == DocumentVersionStatus.REJECTED
                    ? DocumentStatus.REJECTED : DocumentStatus.DELETED);
        document.setScanStatus(version.getScanStatus());
        document.setScanCompletedAt(version.getScanCompletedAt());
        document.setReviewSubmittedAt(version.getReviewSubmittedAt());
        document.setPreviewStatus(version.getPreviewStatus());
        document.setPreviewFileUrl(version.getPreviewFileUrl());
        document.setPreviewError(version.getPreviewError());
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE')")
    public List<DocumentModeration> getHistory(UUID documentId) {
        if (!documentRepository.existsById(documentId)) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        return moderationRepository.findAllByDocumentIdOrderByCreatedAtDesc(documentId);
    }

    private DocumentStatus toDocumentStatus(ModerationAction action) {
        return switch (action) {
            case APPROVED -> DocumentStatus.APPROVED;
            case REJECTED -> DocumentStatus.REJECTED;
            case HIDDEN -> DocumentStatus.DELETED;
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
