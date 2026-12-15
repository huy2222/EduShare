package org.example.edushare.feature.notification.service;

import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.notification.entity.Notification;
import org.example.edushare.feature.notification.entity.NotificationType;
import org.example.edushare.feature.notification.repository.NotificationRepository;
import org.example.edushare.feature.notification.websocket.NotificationWebSocketHandler;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {
    @Mock NotificationRepository notifications;
    @Mock UserRepository users;
    @Mock NotificationWebSocketHandler socket;
    @InjectMocks NotificationService service;

    private final User owner = User.builder().id("owner-id").email("owner@example.com").build();

    @BeforeEach
    void authenticate() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(owner.getEmail(), "unused", List.of()));
    }

    @AfterEach
    void cleanUp() {
        SecurityContextHolder.clearContext();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    @Test
    void unauthenticatedUserCannotReadNotifications() {
        SecurityContextHolder.clearContext();

        assertThatThrownBy(service::getMine)
                .isInstanceOf(AppException.class)
                .satisfies(error -> assertThat(((AppException) error).getErrorCode())
                        .isEqualTo(ErrorCode.UNAUTHENTICATED));
        verify(notifications, never()).findAllByRecipientIdOrderByCreatedAtDesc(any(), any());
    }

    @Test
    void markReadRejectsAnIdOutsideTheCurrentAccount() {
        when(users.findByEmail(owner.getEmail())).thenReturn(Optional.of(owner));
        when(notifications.findByIdAndRecipientId("other-id", owner.getId()))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.markRead("other-id"))
                .isInstanceOf(AppException.class)
                .satisfies(error -> assertThat(((AppException) error).getErrorCode())
                        .isEqualTo(ErrorCode.INVALID_REQUEST));
    }

    @Test
    void rejectionPersistsTheReasonAndPublishesOnlyAfterCommit() {
        Document document = Document.builder().id("document-id").uploader(owner).build();
        document.setLatestVersion(DocumentVersion.builder().document(document).title("Đề thi Java").build());
        when(notifications.save(any(Notification.class))).thenAnswer(call -> call.getArgument(0));
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);

        service.notifyModerationResult(document, false, "Sai nội dung");

        ArgumentCaptor<Notification> saved = ArgumentCaptor.forClass(Notification.class);
        verify(notifications).save(saved.capture());
        assertThat(saved.getValue().getType()).isEqualTo(NotificationType.DOCUMENT_REJECTED);
        assertThat(saved.getValue().getMessage()).contains("Đề thi Java");
        assertThat(saved.getValue().getMessage()).contains("Sai nội dung");
        assertThat(saved.getValue().getRecipient()).isSameAs(owner);
        assertThat(saved.getValue().getTargetType()).isEqualTo("DOCUMENT");
        assertThat(saved.getValue().getTargetId()).isEqualTo("document-id");
        verify(socket, never()).send(any(), any());

        TransactionSynchronizationManager.getSynchronizations()
                .forEach(synchronization -> synchronization.afterCommit());
        verify(socket).send(org.mockito.ArgumentMatchers.eq(owner.getEmail()), any());
    }

    @Test
    void postRejectionNotifiesAuthorWithPostIdAndReason() {
        Post post = Post.builder().id("post-id").author(owner).build();
        when(notifications.save(any(Notification.class))).thenAnswer(call -> call.getArgument(0));

        service.notifyPostModerationResult(post, false, "Tài liệu sai: Nội dung không phù hợp");

        ArgumentCaptor<Notification> saved = ArgumentCaptor.forClass(Notification.class);
        verify(notifications).save(saved.capture());
        assertThat(saved.getValue().getType()).isEqualTo(NotificationType.POST_REJECTED);
        assertThat(saved.getValue().getTargetType()).isEqualTo("POST");
        assertThat(saved.getValue().getTargetId()).isEqualTo("post-id");
        assertThat(saved.getValue().getMessage()).contains("Tài liệu sai", "Nội dung không phù hợp");
        assertThat(saved.getValue().getRecipient()).isSameAs(owner);
    }
}
