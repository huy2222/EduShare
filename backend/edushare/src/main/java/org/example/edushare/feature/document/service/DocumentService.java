package org.example.edushare.feature.document.service;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.academic.repository.FacultyRepository;
import org.example.edushare.feature.academic.repository.MajorRepository;
import org.example.edushare.feature.academic.repository.SubjectRepository;
import org.example.edushare.feature.document.dto.request.DocumentCreateRequest;
import org.example.edushare.feature.document.dto.request.DocumentEditRequest;
import org.example.edushare.feature.document.dto.response.MyDocumentDetailResponse;
import org.example.edushare.feature.document.dto.response.MyDocumentHistoryResponse;
import org.example.edushare.feature.document.dto.response.MyDocumentResponse;
import org.example.edushare.feature.document.dto.response.MyDocumentPageResponse;
import org.example.edushare.feature.document.dto.response.MyDocumentListItemResponse;
import org.example.edushare.feature.document.dto.response.DocumentVersionResponse;
import org.example.edushare.feature.document.dto.response.DocumentScanStatusResponse;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentCommentRepository;
import org.example.edushare.feature.document.repository.DocumentInteractionRepository;
import org.example.edushare.feature.document.repository.DocumentModerationRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.time.LocalDateTime;

@Service
@Validated
@RequiredArgsConstructor
public class DocumentService {

    private final DocumentRepository documentRepository;
    private final UserRepository userRepository;
    private final R2StorageService storageService;
    private final FacultyRepository facultyRepository;
    private final MajorRepository majorRepository;
    private final SubjectRepository subjectRepository;
    private final DocumentModerationRepository moderationRepository;
    private final DocumentInteractionRepository interactionRepository;
    private final DocumentCommentRepository commentRepository;
    private final DocumentVersionRepository versionRepository;

    @Transactional
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_UPLOAD')")
    public Document create(@Valid DocumentCreateRequest request, MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.DOCUMENT_FILE_EMPTY);
        }

        String fileName = StringUtils.getFilename(file.getOriginalFilename());
        FileType fileType = resolveFileType(fileName);
        User uploader = getCurrentUser();
        Subject subject = resolveSubject(request);
        String quarantineKey = storageService.uploadToQuarantine(file);
        Document document = Document.builder()
                .title(request.getTitle().trim())
                .description(trimToNull(request.getDescription()))
                .fileUrl(quarantineKey)
                .fileName(fileName)
                .fileSize(file.getSize())
                .fileType(fileType)
                .documentType(request.getDocumentType())
                .semester(request.getSemester())
                .academicYear(trimToNull(request.getAcademicYear()))
                .uploader(uploader)
                .subject(subject)
                .scanStatus(ScanStatus.PENDING)
                .previewStatus(requiresPdfPreview(fileType) ? PreviewStatus.PENDING : PreviewStatus.NOT_REQUIRED)
                .build();

        try {
            Document saved = documentRepository.saveAndFlush(document);
            DocumentVersion version = DocumentVersion.fromLegacy(saved, 1, DocumentVersionStatus.PENDING_REVIEW);
            version.setStatus(DocumentVersionStatus.PENDING_REVIEW);
            versionRepository.saveAndFlush(version);
            saved.getVersions().add(version);
            saved.setLatestVersion(version);
            documentRepository.save(saved);
            return saved;
        } catch (RuntimeException exception) {
            try {
                storageService.delete(quarantineKey);
            } catch (RuntimeException cleanupException) {
                exception.addSuppressed(cleanupException);
            }
            throw exception;
        }
    }

    @Transactional(readOnly = true)
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public Document getById(UUID documentId) {
        return findDocument(documentId);
    }

    @Transactional(readOnly = true)
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public Page<Document> getApproved(Pageable pageable) {
        return documentRepository.findAllByStatus(DocumentStatus.APPROVED, pageable);
    }

    @Transactional(readOnly = true)
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public List<Document> getCurrentUserDocuments() {
        return documentRepository.findAllByUploaderIdOrderByCreatedAtDesc(getCurrentUser().getId());
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public MyDocumentPageResponse getCurrentUserDocumentResponses(int page, int size) {
        User currentUser = getCurrentUser();
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        var documents = documentRepository.findByUploaderIdOrderByCreatedAtDesc(
                currentUser.getId(), PageRequest.of(safePage, safeSize));
        var documentIds = documents.getContent().stream().map(Document::getId).toList();
        Map<UUID, DocumentRepository.DocumentInteractionSummary> summaries = new HashMap<>();
        if (!documentIds.isEmpty()) {
            documentRepository.summarizeDocumentInteractions(documentIds)
                    .forEach(summary -> summaries.put(UUID.fromString(summary.getDocumentId()), summary));
        }
        Map<String, Long> statusCounts = new HashMap<>();
        documentRepository.countEffectiveStatusesByUploaderId(currentUser.getId()).forEach(item ->
                statusCounts.put(item.getStatus(), item.getTotal()));
        return MyDocumentPageResponse.builder()
                .items(documents.getContent().stream().map(document -> {
                    var summary = summaries.get(document.getId());
                    return MyDocumentListItemResponse.from(document,
                            summary == null ? 0 : summary.getRatingCount(),
                            summary == null ? 0 : summary.getCommentCount());
                }).toList())
                .page(documents.getNumber())
                .size(documents.getSize())
                .totalElements(documents.getTotalElements())
                .statusCounts(statusCounts)
                .build();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public MyDocumentDetailResponse getCurrentUserDocumentDetail(UUID documentId) {
        Document document = getCurrentUserDocument(documentId);
        var ratings = interactionRepository.countRatings(documentId);
        long ratingCount = ratings.stream().mapToLong(DocumentInteractionRepository.RatingCount::getTotal).sum();
        long ratingSum = ratings.stream().mapToLong(row -> (long) row.getStars() * row.getTotal()).sum();
        var related = (document.getStatus() == DocumentStatus.APPROVED || document.getPublishedVersion() != null)
                && document.getScanStatus() == ScanStatus.CLEAN
                ? documentRepository.findTop3BySubjectIdAndIdNotAndStatusAndScanStatusOrderByCreatedAtDescIdDesc(
                        document.getSubject().getId(), documentId, DocumentStatus.APPROVED, ScanStatus.CLEAN)
                .stream().map(MyDocumentResponse::from).toList()
                : List.<MyDocumentResponse>of();
        List<MyDocumentHistoryResponse> history = new ArrayList<>();
        LocalDateTime uploadedAt = document.getCreatedAt();
        history.add(MyDocumentHistoryResponse.builder()
                .id(UUID.nameUUIDFromBytes((documentId + ":uploaded").getBytes()))
                .action("UPLOADED")
                .reason("Tài liệu đã được gửi lên thành công.")
                .moderatorName("Bạn")
                .createdAt(uploadedAt)
                .build());

        if (document.getScanStatus() == ScanStatus.CLEAN || document.getScanStatus() == ScanStatus.INFECTED) {
            history.add(MyDocumentHistoryResponse.builder()
                    .id(UUID.nameUUIDFromBytes((documentId + ":virus-scan").getBytes()))
                    .action(document.getScanStatus() == ScanStatus.CLEAN ? "VIRUS_SCANNED" : "VIRUS_DETECTED")
                    .reason(document.getScanStatus() == ScanStatus.CLEAN
                            ? "Quét virus thành công. Tài liệu được chuyển vào hàng đợi kiểm duyệt."
                            : "Tài liệu không vượt qua bước quét virus.")
                    .moderatorName("Hệ thống quét virus")
                    .createdAt(document.getScanCompletedAt() == null ? document.getUpdatedAt() : document.getScanCompletedAt())
                    .build());
        } else {
            history.add(MyDocumentHistoryResponse.builder()
                    .id(UUID.nameUUIDFromBytes((documentId + ":virus-scanning").getBytes()))
                    .action("VIRUS_SCANNING")
                    .reason("Hệ thống đang kiểm tra an toàn cho tệp tải lên.")
                    .moderatorName("Hệ thống quét virus")
                    .createdAt(document.getUpdatedAt())
                    .build());
        }

        if (document.getScanStatus() == ScanStatus.CLEAN) {
            history.add(MyDocumentHistoryResponse.builder()
                    .id(UUID.nameUUIDFromBytes((documentId + ":pending-review").getBytes()))
                    .action("PENDING_REVIEW")
                    .reason("Tài liệu đã được chuyển vào hàng đợi kiểm duyệt chuyên môn.")
                    .moderatorName("Hệ thống EduShare")
                    .createdAt(document.getReviewSubmittedAt() == null ? document.getUpdatedAt() : document.getReviewSubmittedAt())
                    .build());
        }

        history.addAll(moderationRepository.findAllByDocumentIdOrderByCreatedAtDesc(documentId).stream()
                .map(MyDocumentHistoryResponse::from).toList());
        history.sort(Comparator
                .comparingInt((MyDocumentHistoryResponse item) -> historyPriority(item.getAction()))
                .reversed()
                .thenComparing(MyDocumentHistoryResponse::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())));

        return MyDocumentDetailResponse.builder()
                .document(MyDocumentResponse.from(document))
                .history(history)
                .versions(versionRepository.findAllByDocumentIdOrderByVersionNumberDesc(documentId).stream()
                        .map(DocumentVersionResponse::from).toList())
                .averageRating(ratingCount == 0 ? 0 : (double) ratingSum / ratingCount)
                .ratingCount(ratingCount)
                .commentCount(commentRepository.countByDocumentId(documentId))
                .relatedDocuments(related)
                .build();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public List<DocumentVersionResponse> getCurrentUserDocumentVersions(UUID documentId) {
        getCurrentUserDocument(documentId);
        return versionRepository.findAllByDocumentIdOrderByVersionNumberDesc(documentId).stream()
                .map(DocumentVersionResponse::from).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public DocumentVersionResponse getCurrentUserDocumentEdit(UUID documentId) {
        Document document = getCurrentUserDocument(documentId);
        return DocumentVersionResponse.from(resolveLatestVersion(document));
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_EDIT_OWN')")
    public DocumentVersionResponse updateCurrentUserDocument(UUID documentId,
                                                              @Valid DocumentEditRequest request,
                                                              MultipartFile file) throws IOException {
        Document document = getCurrentUserDocument(documentId);
        DocumentVersion current = ensureLatestVersion(document);
        boolean createNewVersion = document.getPublishedVersion() != null
                && document.getPublishedVersion().getId().equals(current.getId())
                && current.getStatus() == DocumentVersionStatus.APPROVED;
        DocumentVersion version = createNewVersion
                ? DocumentVersion.copyOf(current, document, nextVersionNumber(document))
                : current;

        Subject subject = resolveSubject(request);
        version.setTitle(request.getTitle().trim());
        version.setDescription(trimToNull(request.getDescription()));
        version.setDocumentType(request.getDocumentType());
        version.setSemester(request.getSemester());
        version.setAcademicYear(trimToNull(request.getAcademicYear()));
        version.setSubject(subject);
        version.setRejectionReason(null);
        version.setReviewedBy(null);
        version.setReviewedAt(null);
        version.setStatus(DocumentVersionStatus.DRAFT);

        if (file != null && !file.isEmpty()) {
            String fileName = StringUtils.getFilename(file.getOriginalFilename());
            FileType fileType = resolveFileType(fileName);
            String quarantineKey = storageService.uploadToQuarantine(file);
            version.setFileUrl(quarantineKey);
            version.setFileName(fileName);
            version.setFileSize(file.getSize());
            version.setFileType(fileType);
            version.setScanStatus(ScanStatus.PENDING);
            version.setScanCompletedAt(null);
            version.setReviewSubmittedAt(null);
            version.setPreviewStatus(requiresPdfPreview(fileType)
                    ? PreviewStatus.PENDING : PreviewStatus.NOT_REQUIRED);
            version.setPreviewFileUrl(null);
            version.setPreviewError(null);
        }

        DocumentVersion saved = versionRepository.saveAndFlush(version);
        if (createNewVersion) {
            document.getVersions().add(saved);
            document.setLatestVersion(saved);
        }
        syncLegacyFieldsForNonPublished(document, saved);
        documentRepository.save(document);
        return DocumentVersionResponse.from(saved);
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_EDIT_OWN')")
    public DocumentVersionResponse submitCurrentUserDocumentForReview(UUID documentId) {
        Document document = getCurrentUserDocument(documentId);
        DocumentVersion version = ensureLatestVersion(document);
        if (version.getStatus() == DocumentVersionStatus.APPROVED
                && document.getPublishedVersion() != null
                && document.getPublishedVersion().getId().equals(version.getId())) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        if (version.getScanStatus() == ScanStatus.INFECTED || version.getScanStatus() == ScanStatus.FAILED) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_CLEAN);
        }
        version.setStatus(DocumentVersionStatus.PENDING_REVIEW);
        version.setReviewSubmittedAt(LocalDateTime.now());
        boolean noPublishedVersion = document.getPublishedVersion() == null;
        if (noPublishedVersion) {
            document.setStatus(DocumentStatus.PENDING);
            document.setScanStatus(version.getScanStatus());
            document.setReviewSubmittedAt(version.getReviewSubmittedAt());
        }
        documentRepository.save(document);
        versionRepository.save(version);
        return DocumentVersionResponse.from(version);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public Document getCurrentUserDocument(UUID documentId) {
        Document document = findDocument(documentId);
        if (!document.getUploader().getId().equals(getCurrentUser().getId())) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }
        return document;
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public DocumentScanStatusResponse getCurrentUserDocumentScanStatus(UUID documentId) {
        return DocumentScanStatusResponse.from(getCurrentUserDocument(documentId));
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('DOCUMENT_VIEW')")
    public void incrementViewCount(UUID documentId) {
        if (documentRepository.incrementViewCount(documentId) == 0) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
    }

    @Transactional
    public void incrementDownloadCount(UUID documentId) {
        if (documentRepository.incrementDownloadCount(documentId) == 0) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
    }

    @Transactional
    public Document updateScanStatus(UUID documentId, ScanStatus scanStatus) {
        Document document = findDocument(documentId);
        document.setScanStatus(scanStatus);
        return document;
    }

    @Transactional
    public void delete(UUID documentId) {
        Document document = findDocument(documentId);
        User currentUser = getCurrentUser();
        boolean owner = document.getUploader().getId().equals(currentUser.getId());
        boolean administrator = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(authority -> ("ROLE_ADMIN".equals(authority.getAuthority()) || "DOCUMENT_DELETE_ANY".equals(authority.getAuthority())));

        boolean canDeleteOwn = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(a -> "DOCUMENT_DELETE_OWN".equals(a.getAuthority()));
        if (!administrator && (!owner || !canDeleteOwn)) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }

        document.setStatus(DocumentStatus.DELETED);
    }

    private Document findDocument(UUID documentId) {
        return documentRepository.findById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
    }

    @Transactional
    protected DocumentVersion ensureLatestVersion(Document document) {
        if (document.getLatestVersion() != null) {
            return document.getLatestVersion();
        }
        DocumentVersion existing = versionRepository.findTopByDocumentIdOrderByVersionNumberDesc(document.getId())
                .orElse(null);
        if (existing != null) {
            document.setLatestVersion(existing);
            return existing;
        }
        DocumentVersionStatus status = switch (document.getStatus()) {
            case APPROVED -> DocumentVersionStatus.APPROVED;
            case REJECTED -> DocumentVersionStatus.REJECTED;
            case DELETED -> DocumentVersionStatus.HIDDEN;
            default -> DocumentVersionStatus.PENDING_REVIEW;
        };
        DocumentVersion created = versionRepository.saveAndFlush(DocumentVersion.fromLegacy(document, 1, status));
        document.getVersions().add(created);
        document.setLatestVersion(created);
        if (status == DocumentVersionStatus.APPROVED && document.getScanStatus() == ScanStatus.CLEAN) {
            document.setPublishedVersion(created);
        }
        documentRepository.save(document);
        return created;
    }

    private DocumentVersion resolveLatestVersion(Document document) {
        return document.getLatestVersion() == null ? legacyVersion(document) : document.getLatestVersion();
    }

    private DocumentVersion legacyVersion(Document document) {
        DocumentVersionStatus status = switch (document.getStatus()) {
            case APPROVED -> DocumentVersionStatus.APPROVED;
            case REJECTED -> DocumentVersionStatus.REJECTED;
            case DELETED -> DocumentVersionStatus.HIDDEN;
            default -> DocumentVersionStatus.PENDING_REVIEW;
        };
        return DocumentVersion.fromLegacy(document, 1, status);
    }

    private int nextVersionNumber(Document document) {
        return versionRepository.findAllByDocumentIdOrderByVersionNumberDesc(document.getId()).stream()
                .map(DocumentVersion::getVersionNumber)
                .filter(java.util.Objects::nonNull)
                .findFirst().orElse(0) + 1;
    }

    private void syncLegacyFieldsForNonPublished(Document document, DocumentVersion version) {
        boolean hasDifferentPublishedVersion = document.getPublishedVersion() != null
                && !document.getPublishedVersion().getId().equals(version.getId());
        if (hasDifferentPublishedVersion) {
            return;
        }
        document.setTitle(version.getTitle());
        document.setDescription(version.getDescription());
        document.setFileUrl(version.getFileUrl());
        document.setFileName(version.getFileName());
        document.setFileSize(version.getFileSize());
        document.setFileType(version.getFileType());
        document.setDocumentType(version.getDocumentType());
        document.setSemester(version.getSemester());
        document.setAcademicYear(version.getAcademicYear());
        document.setScanStatus(version.getScanStatus());
        document.setScanCompletedAt(version.getScanCompletedAt());
        document.setReviewSubmittedAt(version.getReviewSubmittedAt());
        document.setPreviewStatus(version.getPreviewStatus());
        document.setPreviewFileUrl(version.getPreviewFileUrl());
        document.setPreviewError(version.getPreviewError());
        document.setStatus(switch (version.getStatus()) {
            case APPROVED -> DocumentStatus.APPROVED;
            case REJECTED -> DocumentStatus.REJECTED;
            case HIDDEN -> DocumentStatus.DELETED;
            default -> DocumentStatus.PENDING;
        });
    }

    private User getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }

        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }

    private FileType resolveFileType(String fileName) {
        try {
            return FileType.fromFileName(fileName);
        } catch (IllegalArgumentException exception) {
            throw new AppException(ErrorCode.DOCUMENT_FILE_TYPE_UNSUPPORTED);
        }
    }

    private int historyPriority(String action) {
        return switch (action) {
            case "APPROVED", "REJECTED", "HIDDEN" -> 4;
            case "PENDING_REVIEW" -> 3;
            case "VIRUS_SCANNED", "VIRUS_DETECTED", "VIRUS_SCANNING" -> 2;
            case "UPLOADED" -> 1;
            default -> 0;
        };
    }

    private Subject resolveSubject(DocumentCreateRequest request) {
        if (!facultyRepository.existsById(request.getFacultyId())) {
            throw new AppException(ErrorCode.FACULTY_NOT_FOUND);
        }

        majorRepository.findByIdAndFacultyId(request.getMajorId(), request.getFacultyId())
                .orElseThrow(() -> new AppException(ErrorCode.MAJOR_NOT_FOUND));

        return subjectRepository.findByIdAndMajorId(request.getSubjectId(), request.getMajorId())
                .orElseThrow(() -> new AppException(ErrorCode.SUBJECT_NOT_FOUND));
    }

    private Subject resolveSubject(DocumentEditRequest request) {
        if (!facultyRepository.existsById(request.getFacultyId())) {
            throw new AppException(ErrorCode.FACULTY_NOT_FOUND);
        }

        majorRepository.findByIdAndFacultyId(request.getMajorId(), request.getFacultyId())
                .orElseThrow(() -> new AppException(ErrorCode.MAJOR_NOT_FOUND));

        return subjectRepository.findByIdAndMajorId(request.getSubjectId(), request.getMajorId())
                .orElseThrow(() -> new AppException(ErrorCode.SUBJECT_NOT_FOUND));
    }

    private String trimToNull(String value) {
        if (!StringUtils.hasText(value)) {
            return null;
        }
        return value.trim();
    }

    private boolean requiresPdfPreview(FileType fileType) {
        return switch (fileType) {
            case DOC, DOCX, PPT, PPTX, XLS, XLSX -> true;
            default -> false;
        };
    }
}
