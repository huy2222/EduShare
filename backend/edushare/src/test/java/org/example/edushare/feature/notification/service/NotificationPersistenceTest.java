package org.example.edushare.feature.notification.service;

import jakarta.persistence.EntityManager;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.feature.notification.entity.Notification;
import org.example.edushare.feature.notification.entity.NotificationType;
import org.example.edushare.feature.notification.repository.NotificationRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.security.test.context.support.WithMockUser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DataJpaTest
@WithMockUser(username = "owner-notifications@example.com")
class NotificationPersistenceTest {
    @Autowired NotificationRepository notifications;
    @Autowired UserRepository users;
    @Autowired EntityManager entityManager;

    private NotificationService service;
    private User owner;
    private User other;

    @BeforeEach
    void setUp() {
        service = new NotificationService(notifications, users, null);
        owner = users.save(User.builder().email("owner-notifications@example.com").build());
        other = users.save(User.builder().email("other-notifications@example.com").build());
    }

    @Test
    void listCountAndMarkReadAreScopedToTheSignedInAccount() {
        Notification first = save(owner, "First");
        Notification second = save(owner, "Second");
        Notification someoneElses = save(other, "Private");
        entityManager.flush();
        entityManager.clear();

        assertThat(service.getMine()).extracting(item -> item.id())
                .containsExactlyInAnyOrder(first.getId(), second.getId());
        assertThat(service.unreadCount()).isEqualTo(2);
        assertThatThrownBy(() -> service.markRead(someoneElses.getId()))
                .isInstanceOf(AppException.class);

        assertThat(service.markRead(first.getId()).read()).isTrue();
        entityManager.flush();
        entityManager.clear();
        assertThat(service.unreadCount()).isEqualTo(1);
        assertThat(notifications.findById(someoneElses.getId()).orElseThrow().isRead()).isFalse();

        service.markAllRead();
        entityManager.flush();
        entityManager.clear();
        assertThat(service.unreadCount()).isZero();
        assertThat(notifications.findById(someoneElses.getId()).orElseThrow().isRead()).isFalse();
    }

    @ParameterizedTest
    @EnumSource(NotificationType.class)
    void notificationTypesSurviveDatabaseRoundTrip(NotificationType type) {
        Notification notification = notifications.saveAndFlush(Notification.builder()
                .recipient(owner)
                .type(type)
                .title("Notification")
                .message("Notification")
                .build());
        entityManager.clear();

        assertThat(notifications.findById(notification.getId()).orElseThrow().getType())
                .isEqualTo(type);
    }

    @Test
    void normalizedTargetsSurviveRoundTripAndKeepLegacyResponseLinks() {
        notifications.save(Notification.builder().recipient(owner)
                .type(NotificationType.DOCUMENT_APPROVED).title("Document").message("Document")
                .targetType("DOCUMENT").targetId("document-id").build());
        notifications.save(Notification.builder().recipient(owner)
                .type(NotificationType.POST_APPROVED).title("Post").message("Post")
                .targetType("POST").targetId("post-id").build());
        notifications.save(Notification.builder().recipient(owner)
                .type(NotificationType.FRIEND_REQUEST_ACCEPTED).title("Friend").message("Friend")
                .actorId(other.getId()).targetType("USER").targetId(other.getId()).build());
        entityManager.flush();
        entityManager.clear();

        assertThat(service.getMine()).hasSize(3).allSatisfy(item -> {
            switch (item.targetType()) {
                case "DOCUMENT" -> {
                    assertThat(item.targetId()).isEqualTo("document-id");
                    assertThat(item.documentId()).isEqualTo("document-id");
                    assertThat(item.postId()).isNull();
                }
                case "POST" -> {
                    assertThat(item.targetId()).isEqualTo("post-id");
                    assertThat(item.postId()).isEqualTo("post-id");
                    assertThat(item.documentId()).isNull();
                }
                case "USER" -> {
                    assertThat(item.targetId()).isEqualTo(other.getId());
                    assertThat(item.actorId()).isEqualTo(other.getId());
                    assertThat(item.documentId()).isNull();
                    assertThat(item.postId()).isNull();
                }
                default -> throw new AssertionError("Unexpected notification target");
            }
        });
    }

    private Notification save(User recipient, String title) {
        return notifications.save(Notification.builder()
                .recipient(recipient)
                .type(NotificationType.DOCUMENT_APPROVED)
                .title(title)
                .message(title)
                .build());
    }
}
