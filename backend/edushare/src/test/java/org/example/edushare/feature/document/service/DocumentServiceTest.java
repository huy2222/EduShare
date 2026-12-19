package org.example.edushare.feature.document.service;

import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.academic.entity.Major;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.academic.repository.FacultyRepository;
import org.example.edushare.feature.academic.repository.MajorRepository;
import org.example.edushare.feature.academic.repository.SubjectRepository;
import org.example.edushare.feature.document.dto.request.DocumentCreateRequest;
import org.example.edushare.feature.document.dto.request.DocumentEditRequest;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.DocumentType;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.Semester;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentModerationRepository;
import org.example.edushare.feature.document.repository.DocumentInteractionRepository;
import org.example.edushare.feature.document.repository.DocumentCommentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.IOException;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DocumentServiceTest {

    @Mock
    private DocumentRepository documentRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private R2StorageService storageService;
    @Mock
    private FacultyRepository facultyRepository;
    @Mock
    private MajorRepository majorRepository;
    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private DocumentModerationRepository moderationRepository;
    @Mock
    private DocumentInteractionRepository interactionRepository;
    @Mock
    private DocumentCommentRepository commentRepository;
    @Mock
    private DocumentVersionRepository versionRepository;

    private DocumentService documentService;

    @BeforeEach
    void setUp() {
        ModerationSettings moderationSettings = new ModerationSettings();
        moderationSettings.setEnabled(true);
        documentService = new DocumentService(
                documentRepository,
                userRepository,
                storageService,
                facultyRepository,
                majorRepository,
                subjectRepository,
                moderationRepository,
                interactionRepository,
                commentRepository,
                versionRepository,
                moderationSettings
        );
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("student@example.com", "", List.of())
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void createUploadsFileAndPersistsDocumentMetadata() throws IOException {
        User uploader = User.builder().id("user-id").email("student@example.com").build();
        Major major = Major.builder().id("major-id").build();
        Subject subject = Subject.builder()
                .id("subject-id").code("INT1301").name("Data Structures").credits(3).build();
        MockMultipartFile file = new MockMultipartFile(
                "file", "lecture.PDF", "application/pdf", "content".getBytes()
        );
        DocumentCreateRequest request = DocumentCreateRequest.builder()
                .title("Lecture 1")
                .description("Introduction")
                .documentType(DocumentType.LECTURE_NOTE)
                .semester(Semester.FIRST)
                .academicYear("2026-2027")
                .facultyId("faculty-id")
                .majorId("major-id")
                .subjectId("subject-id")
                .build();

        when(userRepository.findByEmail("student@example.com")).thenReturn(Optional.of(uploader));
        when(facultyRepository.existsById("faculty-id")).thenReturn(true);
        when(majorRepository.findByIdAndFacultyId("major-id", "faculty-id"))
                .thenReturn(Optional.of(major));
        when(subjectRepository.findByIdAndMajorId("subject-id", "major-id"))
                .thenReturn(Optional.of(subject));
        when(storageService.uploadToQuarantine(file)).thenReturn("quarantine/generated.pdf");
        when(documentRepository.save(any(Document.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(documentRepository.saveAndFlush(any(Document.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Document result = documentService.create(request, file);

        assertEquals("Lecture 1", result.getTitle());
        assertEquals("quarantine/generated.pdf", result.getFileUrl());
        assertEquals("lecture.PDF", result.getFileName());
        assertEquals(FileType.PDF, result.getFileType());
        assertEquals(PreviewStatus.NOT_REQUIRED, result.getPreviewStatus());
        assertEquals(org.example.edushare.feature.document.entity.ScanStatus.PENDING, result.getScanStatus());
        assertEquals(DocumentType.LECTURE_NOTE, result.getDocumentType());
        assertEquals(uploader, result.getUploader());
        assertEquals(subject, result.getSubject());
        assertEquals(true, result.getLatestVersion().isAutoModerationPending());
    }

    @ParameterizedTest
    @ValueSource(strings = {"doc", "docx", "ppt", "pptx", "xls", "xlsx"})
    void createQueuesOfficeDocumentForPdfPreview(String extension) throws IOException {
        User uploader = User.builder().id("user-id").email("student@example.com").build();
        Major major = Major.builder().id("major-id").build();
        Subject subject = Subject.builder().id("subject-id").code("INT1301").name("Data Structures").credits(3).build();
        MockMultipartFile file = new MockMultipartFile("file", "lecture." + extension,
                "application/octet-stream", "content".getBytes());
        DocumentCreateRequest request = DocumentCreateRequest.builder()
                .title("Lecture 1").documentType(DocumentType.LECTURE_NOTE)
                .facultyId("faculty-id").majorId("major-id").subjectId("subject-id").build();

        when(userRepository.findByEmail("student@example.com")).thenReturn(Optional.of(uploader));
        when(facultyRepository.existsById("faculty-id")).thenReturn(true);
        when(majorRepository.findByIdAndFacultyId("major-id", "faculty-id")).thenReturn(Optional.of(major));
        when(subjectRepository.findByIdAndMajorId("subject-id", "major-id")).thenReturn(Optional.of(subject));
        when(storageService.uploadToQuarantine(file)).thenReturn("quarantine/generated." + extension);
        when(documentRepository.save(any(Document.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(documentRepository.saveAndFlush(any(Document.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Document result = documentService.create(request, file);

        assertEquals(PreviewStatus.PENDING, result.getPreviewStatus());
    }

    @Test
    void createRejectsUnsupportedFileBeforeUploading() throws IOException {
        MockMultipartFile file = new MockMultipartFile(
                "file", "archive.zip", "application/zip", "content".getBytes()
        );
        DocumentCreateRequest request = DocumentCreateRequest.builder()
                .title("Archive")
                .documentType(DocumentType.OTHER)
                .facultyId("faculty-id")
                .majorId("major-id")
                .subjectId("subject-id")
                .build();

        AppException exception = assertThrows(
                AppException.class,
                () -> documentService.create(request, file)
        );

        assertEquals(ErrorCode.DOCUMENT_FILE_TYPE_UNSUPPORTED, exception.getErrorCode());
        verify(storageService, never()).upload(any());
        verify(documentRepository, never()).save(any());
    }

    @Test
    void createRejectsMajorOutsideSelectedFacultyBeforeUploading() throws IOException {
        User uploader = User.builder().id("user-id").email("student@example.com").build();
        MockMultipartFile file = new MockMultipartFile(
                "file", "lecture.pdf", "application/pdf", "content".getBytes()
        );
        DocumentCreateRequest request = DocumentCreateRequest.builder()
                .title("Lecture")
                .documentType(DocumentType.LECTURE_NOTE)
                .facultyId("faculty-id")
                .majorId("major-id")
                .subjectId("subject-id")
                .build();

        when(userRepository.findByEmail("student@example.com")).thenReturn(Optional.of(uploader));
        when(facultyRepository.existsById("faculty-id")).thenReturn(true);
        when(majorRepository.findByIdAndFacultyId("major-id", "faculty-id"))
                .thenReturn(Optional.empty());

        AppException exception = assertThrows(
                AppException.class,
                () -> documentService.create(request, file)
        );

        assertEquals(ErrorCode.MAJOR_NOT_FOUND, exception.getErrorCode());
        verify(storageService, never()).upload(any());
        verify(documentRepository, never()).save(any());
    }

    @Test
    void editingApprovedDocumentCreatesNewVersionAndKeepsPublishedVersion() throws IOException {
        User uploader = User.builder().id("user-id").email("student@example.com").build();
        Subject subject = Subject.builder().id("subject-id").code("INT1301").name("Data Structures").credits(3).build();
        Document document = Document.builder().id("document-id")
                .status(org.example.edushare.feature.document.entity.DocumentStatus.PUBLISHED)
                .uploader(uploader).build();
        DocumentVersion published = DocumentVersion.builder().id("version-id").document(document)
                .versionNumber(1).title("Old title").description("Old description").subject(subject)
                .documentType(DocumentType.LECTURE_NOTE).fileUrl("documents/v1.pdf").fileName("v1.pdf")
                .fileSize(4L).fileType(FileType.PDF).status(DocumentVersionStatus.APPROVED)
                .scanStatus(ScanStatus.CLEAN).previewStatus(PreviewStatus.NOT_REQUIRED).build();
        document.setLatestVersion(published);
        document.setPublishedVersion(published);
        when(documentRepository.findById(document.getId())).thenReturn(Optional.of(document));
        when(userRepository.findByEmail("student@example.com")).thenReturn(Optional.of(uploader));
        when(facultyRepository.existsById("faculty-id")).thenReturn(true);
        when(majorRepository.findByIdAndFacultyId("major-id", "faculty-id"))
                .thenReturn(Optional.of(Major.builder().id("major-id").build()));
        when(subjectRepository.findByIdAndMajorId("subject-id", "major-id")).thenReturn(Optional.of(subject));
        when(versionRepository.findAllByDocumentIdOrderByVersionNumberDesc(document.getId()))
                .thenReturn(List.of(published));
        when(versionRepository.saveAndFlush(any(DocumentVersion.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(documentRepository.save(any(Document.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DocumentEditRequest request = DocumentEditRequest.builder().title("New title")
                .description("New description").documentType(DocumentType.LECTURE_NOTE)
                .facultyId("faculty-id").majorId("major-id").subjectId("subject-id").build();
        var result = documentService.updateCurrentUserDocument(document.getId(), request, null);

        assertEquals(2, result.getVersionNumber());
        assertEquals("New title", result.getTitle());
        assertEquals(published.getId(), document.getPublishedVersion().getId());
        assertEquals(2, document.getLatestVersion().getVersionNumber());
        assertEquals("documents/v1.pdf", document.getPublishedVersion().getFileUrl());
        assertEquals(false, document.getLatestVersion().isAutoModerationPending());
        assertEquals("PENDING", result.getStatus());
        assertNotNull(document.getLatestVersion().getReviewSubmittedAt());
    }

    @Test
    void editingRejectedDocumentSubmitsItForReviewWithoutCreatingDraft() throws IOException {
        User uploader = User.builder().id("user-id").email("student@example.com").build();
        Subject subject = Subject.builder().id("subject-id").code("INT1301").name("Data Structures").credits(3).build();
        Document document = Document.builder().id("document-id")
                .status(org.example.edushare.feature.document.entity.DocumentStatus.UNPUBLISHED)
                .uploader(uploader).build();
        DocumentVersion version = DocumentVersion.builder().id("version-id").document(document)
                .versionNumber(1).title("Old title").subject(subject)
                .documentType(DocumentType.LECTURE_NOTE).fileUrl("documents/v1.pdf").fileName("v1.pdf")
                .fileSize(4L).fileType(FileType.PDF).status(DocumentVersionStatus.REJECTED)
                .scanStatus(ScanStatus.CLEAN).previewStatus(PreviewStatus.NOT_REQUIRED).build();
        document.setLatestVersion(version);
        when(documentRepository.findById(document.getId())).thenReturn(Optional.of(document));
        when(userRepository.findByEmail("student@example.com")).thenReturn(Optional.of(uploader));
        when(facultyRepository.existsById("faculty-id")).thenReturn(true);
        when(majorRepository.findByIdAndFacultyId("major-id", "faculty-id"))
                .thenReturn(Optional.of(Major.builder().id("major-id").build()));
        when(subjectRepository.findByIdAndMajorId("subject-id", "major-id")).thenReturn(Optional.of(subject));
        when(versionRepository.saveAndFlush(any(DocumentVersion.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        DocumentEditRequest request = DocumentEditRequest.builder().title("Corrected title")
                .documentType(DocumentType.LECTURE_NOTE)
                .facultyId("faculty-id").majorId("major-id").subjectId("subject-id").build();
        var result = documentService.updateCurrentUserDocument(document.getId(), request, null);

        assertEquals("PENDING", result.getStatus());
        assertEquals(DocumentVersionStatus.PENDING, version.getStatus());
        assertNotNull(version.getReviewSubmittedAt());
    }

    @Test
    void getCurrentUserDocumentResponsesExcludesDeletedDocuments() {
        User uploader = User.builder().id("user-id").email("student@example.com").build();
        when(userRepository.findByEmail("student@example.com")).thenReturn(Optional.of(uploader));
        when(documentRepository.findByUploaderIdAndStatusNotOrderByCreatedAtDesc(
                eq("user-id"),
                eq(org.example.edushare.feature.document.entity.DocumentStatus.DELETED),
                any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(org.springframework.data.domain.Page.empty());
        when(documentRepository.countEffectiveStatusesByUploaderId("user-id")).thenReturn(List.of());

        var response = documentService.getCurrentUserDocumentResponses(0, 6);

        assertEquals(0, response.getTotalElements());
        verify(documentRepository).findByUploaderIdAndStatusNotOrderByCreatedAtDesc(
                eq("user-id"),
                eq(org.example.edushare.feature.document.entity.DocumentStatus.DELETED),
                any(org.springframework.data.domain.Pageable.class));
    }

    @Test
    void getCurrentUserDocumentThrowsNotFoundWhenDeleted() {
        User uploader = User.builder().id("user-id").email("student@example.com").build();
        Document deleted = Document.builder().id("doc-deleted")
                .status(org.example.edushare.feature.document.entity.DocumentStatus.DELETED)
                .uploader(uploader).build();
        when(documentRepository.findById("doc-deleted")).thenReturn(Optional.of(deleted));
        when(userRepository.findByEmail("student@example.com")).thenReturn(Optional.of(uploader));

        AppException ex = assertThrows(AppException.class,
                () -> documentService.getCurrentUserDocument("doc-deleted"));
        assertEquals(ErrorCode.DOCUMENT_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    void hiddenDocumentWithApprovedVersionReturnsHiddenStatusInPersonalLibrary() {
        User uploader = User.builder().id("user-id").email("student@example.com").build();
        DocumentVersion approvedVersion = DocumentVersion.builder()
                .id("ver-1")
                .title("Đề cương OOP")
                .status(DocumentVersionStatus.APPROVED)
                .scanStatus(ScanStatus.CLEAN)
                .build();
        Document hidden = Document.builder()
                .id("doc-hidden")
                .uploader(uploader)
                .status(org.example.edushare.feature.document.entity.DocumentStatus.HIDDEN)
                .latestVersion(approvedVersion)
                .publishedVersion(approvedVersion)
                .build();

        var detail = org.example.edushare.feature.document.dto.response.MyDocumentResponse.from(hidden);
        var listItem = org.example.edushare.feature.document.dto.response.MyDocumentListItemResponse.from(hidden, 2, 1);

        assertEquals("HIDDEN", detail.getStatus());
        assertEquals(false, detail.isPublished());
        assertEquals("HIDDEN", listItem.getStatus());
        assertEquals(false, listItem.isPublished());
    }
}
