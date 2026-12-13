package org.example.edushare.feature.notification.service;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.notification.dto.NotificationResponse;
import org.example.edushare.feature.notification.entity.Notification;
import org.example.edushare.feature.notification.entity.NotificationType;
import org.example.edushare.feature.notification.repository.NotificationRepository;
import org.example.edushare.feature.notification.websocket.NotificationWebSocketHandler;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;

@Service
@RequiredArgsConstructor
public class NotificationService {
    private static final int MAX_NOTIFICATIONS = 100;

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final NotificationWebSocketHandler webSocketHandler;

    @Transactional(readOnly = true)
    public List<NotificationResponse> getMine() {
        User user = currentUser();
        return notificationRepository
                .findAllByRecipientIdOrderByCreatedAtDesc(user.getId(), PageRequest.of(0, MAX_NOTIFICATIONS))
                .stream().map(NotificationResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public long unreadCount() {
        return notificationRepository.countByRecipientIdAndReadFalse(currentUser().getId());
    }

    @Transactional
    public NotificationResponse markRead(String id) {
        User user = currentUser();
        Notification notification = notificationRepository.findByIdAndRecipientId(id, user.getId())
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_REQUEST));
        notification.setRead(true);
        return NotificationResponse.from(notification);
    }

    @Transactional
    public void markAllRead() {
        notificationRepository.markAllRead(currentUser().getId());
    }

    @Transactional
    public void notifyPendingReview(Document document) {
        userRepository.findDistinctByRoles_Name("ADMIN").forEach(admin -> create(
                admin,
                NotificationType.DOCUMENT_PENDING_REVIEW,
                "Có tài liệu mới cần duyệt",
                "Tài liệu \u201c" + document.getTitle() + "\u201d đã quét an toàn và đang chờ phê duyệt.",
                document.getId()));
    }

    @Transactional
    public void notifyScanCompleted(Document document) {
        create(document.getUploader(), NotificationType.DOCUMENT_SCAN_COMPLETED,
                "Tài liệu đã được quét virus",
                "Tài liệu \u201c" + document.getTitle() + "\u201d đã quét xong và đang chờ quản trị viên phê duyệt.",
                document.getId());
    }

    @Transactional
    public void notifyVirusRejected(Document document) {
        create(document.getUploader(), NotificationType.DOCUMENT_REJECTED_VIRUS,
                "Tài liệu bị từ chối do nghi vấn virus",
                "Tài liệu \u201c" + document.getTitle() + "\u201d không vượt qua bước kiểm tra an toàn và đã bị từ chối.",
                document.getId());
    }

    @Transactional
    public void notifyModerationResult(Document document, boolean approved, String reason) {
        String message = approved
                ? "Tài liệu \u201c" + document.getTitle() + "\u201d đã được phê duyệt và công khai trên hệ thống."
                : "Tài liệu \u201c" + document.getTitle() + "\u201d đã bị từ chối."
                    + (reason == null ? "" : " Lý do: " + reason);
        create(document.getUploader(),
                approved ? NotificationType.DOCUMENT_APPROVED : NotificationType.DOCUMENT_REJECTED,
                approved ? "Tài liệu đã được phê duyệt" : "Tài liệu đã bị từ chối",
                message,
                document.getId());
    }

    @Transactional
    public void notifyPostModerationResult(Post post, boolean approved, String reason) {
        String message = approved
                ? "Bài viết của bạn đã được phê duyệt và công khai trên hệ thống."
                : "Bài viết của bạn đã bị từ chối. Lý do: " + reason;
        create(post.getAuthor(), approved ? NotificationType.POST_APPROVED : NotificationType.POST_REJECTED,
                approved ? "Bài viết đã được phê duyệt" : "Bài viết đã bị từ chối",
                message, null, post.getId());
    }

    @Transactional
    public void notifyFriendRequest(User recipient, User actor) {
        if (recipient == null || actor == null || recipient.getId().equals(actor.getId())) {
            return;
        }
        String actorName = actorName(actor);
        createSocial(recipient, actor, NotificationType.FRIEND_REQUEST_RECEIVED,
                "Lời mời kết bạn mới",
                actorName + " đã gửi cho bạn lời mời kết bạn.",
                "USER", actor.getId());
    }

    @Transactional
    public void notifyFriendAccepted(User recipient, User actor) {
        if (recipient == null || actor == null || recipient.getId().equals(actor.getId())) {
            return;
        }
        String actorName = actorName(actor);
        createSocial(recipient, actor, NotificationType.FRIEND_REQUEST_ACCEPTED,
                "Lời mời kết bạn được chấp nhận",
                actorName + " đã chấp nhận lời mời kết bạn của bạn.",
                "USER", actor.getId());
    }

    @Transactional
    public void notifyPostLiked(User recipient, User actor, String postId) {
        if (recipient == null || actor == null || recipient.getId().equals(actor.getId())) {
            return;
        }
        String actorName = actorName(actor);
        createSocial(recipient, actor, NotificationType.POST_LIKED,
                "Bài viết có lượt thích mới",
                actorName + " đã thích bài viết của bạn.",
                "POST", postId);
    }

    @Transactional
    public void notifyPostCommented(User recipient, User actor, String postId, boolean isReply) {
        if (recipient == null || actor == null || recipient.getId().equals(actor.getId())) {
            return;
        }
        String actorName = actorName(actor);
        createSocial(recipient, actor,
                isReply ? NotificationType.POST_COMMENT_REPLIED : NotificationType.POST_COMMENTED,
                isReply ? "Có phản hồi bình luận mới" : "Bài viết có bình luận mới",
                isReply ? actorName + " đã trả lời bình luận của bạn." : actorName + " đã bình luận về bài viết của bạn.",
                "POST", postId);
    }

    private String actorName(User actor) {
        if (actor.getProfile() != null && actor.getProfile().getFullName() != null
                && !actor.getProfile().getFullName().isBlank()) {
            return actor.getProfile().getFullName().trim();
        }
        return "Thành viên EduShare";
    }

    private void create(User recipient, NotificationType type, String title, String message, String documentId) {
        create(recipient, type, title, message, documentId, null);
    }

    private void create(User recipient, NotificationType type, String title, String message,
                        String documentId, String postId) {
        String targetType = postId != null ? "POST" : (documentId != null ? "DOCUMENT" : null);
        String targetId = postId != null ? postId : documentId;
        Notification saved = notificationRepository.save(Notification.builder()
                .recipient(recipient)
                .type(type)
                .title(title)
                .message(message)
                .documentId(documentId)
                .postId(postId)
                .targetType(targetType)
                .targetId(targetId)
                .build());
        publish(recipient, saved);
    }

    private void createSocial(User recipient, User actor, NotificationType type,
                              String title, String message, String targetType, String targetId) {
        Notification saved = notificationRepository.save(Notification.builder()
                .recipient(recipient)
                .actorId(actor.getId())
                .type(type)
                .title(title)
                .message(message)
                .postId("POST".equals(targetType) ? targetId : null)
                .targetType(targetType)
                .targetId(targetId)
                .build());
        publish(recipient, saved);
    }

    private void publish(User recipient, Notification saved) {
        NotificationResponse response = NotificationResponse.from(saved);
        Runnable publish = () -> webSocketHandler.send(recipient.getEmail(), response);

        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    publish.run();
                }
            });
        } else {
            publish.run();
        }
    }

    private User currentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }
}
