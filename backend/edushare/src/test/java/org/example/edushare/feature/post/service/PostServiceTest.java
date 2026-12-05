package org.example.edushare.feature.post.service;

import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.post.dto.request.CreatePostRequest;
import org.example.edushare.feature.post.dto.request.PostDocumentRequest;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.*;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PostServiceTest {
    @Mock PostRepository posts;
    @Mock PostVersionRepository versions;
    @Mock PostModerationRepository moderations;
    @Mock PostVersionImageRepository images;
    @Mock PostVersionDocumentRepository documentLinks;
    @Mock PostImageUploadRepository uploads;
    @Mock DocumentRepository documents;
    @Mock UserRepository users;
    @Mock R2StorageService storage;
    @InjectMocks PostService service;

    @BeforeEach
    void authenticate() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("writer@example.com", "unused", List.of()));
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void createRejectsAnEmptyPostBeforeWritingAnything() {
        when(users.findByEmail("writer@example.com"))
                .thenReturn(Optional.of(User.builder().id("writer-id").email("writer@example.com").build()));

        assertError(ErrorCode.POST_EMPTY, CreatePostRequest.builder()
                .content("   ").visibility(PostVisibility.PUBLIC).build());
        verify(posts, never()).saveAndFlush(any(Post.class));
    }

    @Test
    void createRejectsUnsupportedVisibilityAndDuplicateDocuments() {
        when(users.findByEmail("writer@example.com"))
                .thenReturn(Optional.of(User.builder().id("writer-id").email("writer@example.com").build()));

        assertError(ErrorCode.POST_VISIBILITY_UNSUPPORTED, CreatePostRequest.builder()
                .content("Text").visibility(PostVisibility.FOLLOWERS).build());
        assertError(ErrorCode.POST_DOCUMENT_DUPLICATE, CreatePostRequest.builder()
                .content("Text").visibility(PostVisibility.PUBLIC)
                .documents(List.of(
                        PostDocumentRequest.builder().documentId("same-id").displayOrder(0).build(),
                        PostDocumentRequest.builder().documentId("same-id").displayOrder(1).build()))
                .build());
        verify(documents, never()).findAllById(any());
        verify(posts, never()).saveAndFlush(any(Post.class));
    }

    @Test
    void publicFeedCapsPageSizeAndOnlyRequestsApprovedPublicPosts() {
        when(posts.findPublishedFeed(eq(PostStatus.PUBLISHED), eq(PostVersionStatus.APPROVED),
                eq(PostVisibility.PUBLIC), any(Pageable.class)))
                .thenAnswer(call -> Page.empty(call.getArgument(3)));

        var result = service.feed(-3, 100);

        ArgumentCaptor<Pageable> page = ArgumentCaptor.forClass(Pageable.class);
        verify(posts).findPublishedFeed(eq(PostStatus.PUBLISHED), eq(PostVersionStatus.APPROVED),
                eq(PostVisibility.PUBLIC), page.capture());
        assertThat(page.getValue().getPageNumber()).isZero();
        assertThat(page.getValue().getPageSize()).isEqualTo(30);
        assertThat(result.getItems()).isEmpty();
    }

    private void assertError(ErrorCode code, CreatePostRequest request) {
        assertThatThrownBy(() -> service.create(request))
                .isInstanceOf(AppException.class)
                .satisfies(error -> assertThat(((AppException) error).getErrorCode()).isEqualTo(code));
    }
}
