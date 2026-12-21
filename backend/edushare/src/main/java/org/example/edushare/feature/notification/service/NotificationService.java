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
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.report.entity.ContentReport;
import org.example.edushare.feature.report.entity.ReportTargetType;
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
        if (document == null) return;
        userRepository.findActiveStaffWithAnyPermission(
                        List.of("DOCUMENT_APPROVE", "DOCUMENT_REJECT", "APPROVE_DOCUMENT"))
                .forEach(staff -> createTarget(
                        staff,
                        NotificationType.DOCUMENT_PENDING_REVIEW,
                        "Có tài liệu mới cần duyệt",
                        "Tài liệu \u201c" + document.getTitle() + "\u201d đã quét an toàn và đang chờ phê duyệt.",
                        "DOCUMENT",
                        document.getId()));
    }

    @Transactional
    public void notifyDocumentVisibility(Document document, boolean hidden, String reason) {
        if (document == null || document.getUploader() == null) return;
        String detail = reason == null || reason.isBlank() ? "" : " Lý do: " + reason.trim();
        String message = hidden
                ? "Tài liệu \u201c" + document.getTitle() + "\u201d đã bị quản trị viên ẩn khỏi hệ thống." + detail
                : "Tài liệu \u201c" + document.getTitle() + "\u201d đã được khôi phục hiển thị công khai." + detail;
        createTarget(
                document.getUploader(),
                hidden ? NotificationType.DOCUMENT_HIDDEN : NotificationType.DOCUMENT_RESTORED,
                hidden ? "Tài liệu của bạn đã bị ẩn" : "Tài liệu đã được khôi phục hiển thị",
                message,
                "DOCUMENT",
                document.getId());
    }

    @Transactional
    public void notifyPostPendingReview(Post post) {
        if (post == null) return;
        String author = actorName(post.getAuthor());
        userRepository.findActiveStaffWithAnyPermission(
                        List.of("POST_APPROVE", "POST_REJECT", "APPROVE_POST"))
                .forEach(staff -> createTarget(
                        staff,
                        NotificationType.POST_PENDING_REVIEW,
                        "Có bài viết mới cần duyệt",
                        author + " đã gửi một bài viết mới đang chờ kiểm duyệt.",
                        "POST",
                        post.getId()));
    }

    @Transactional
    public void notifyPostVisibility(Post post, boolean hidden, String reason) {
        if (post == null || post.getAuthor() == null) return;
        String detail = reason == null || reason.isBlank() ? "" : " Lý do: " + reason.trim();
        String message = hidden
                ? "Bài viết của bạn đã bị quản trị viên ẩn khỏi bảng tin." + detail
                : "Bài viết của bạn đã được khôi phục hiển thị trên bảng tin." + detail;
        createTarget(
                post.getAuthor(),
                hidden ? NotificationType.POST_HIDDEN : NotificationType.POST_RESTORED,
                hidden ? "Bài viết của bạn đã bị ẩn" : "Bài viết đã được khôi phục hiển thị",
                message,
                "POST",
                post.getId());
    }

    @Transactional
    public void notifyQuizVisibility(Quiz quiz, boolean hidden, String reason) {
        if (quiz == null || quiz.getCreator() == null) return;
        String detail = reason == null || reason.isBlank() ? "" : " Lý do: " + reason.trim();
        String message = hidden
                ? "Bộ trắc nghiệm \u201c" + quiz.getTitle() + "\u201d đã bị quản trị viên ẩn khỏi hệ thống." + detail
                : "Bộ trắc nghiệm \u201c" + quiz.getTitle() + "\u201d đã được khôi phục hiển thị công khai." + detail;
        createTarget(
                quiz.getCreator(),
                hidden ? NotificationType.QUIZ_HIDDEN : NotificationType.QUIZ_RESTORED,
                hidden ? "Bộ trắc nghiệm của bạn đã bị ẩn" : "Bộ trắc nghiệm đã được khôi phục hiển thị",
                message,
                "QUIZ",
                quiz.getId());
    }

    @Transactional
    public void notifyCommentVisibility(User author, boolean hidden, String targetType, String targetId, String reason) {
        if (author == null) return;
        String detail = reason == null || reason.isBlank() ? "" : " Lý do: " + reason.trim();
        String message = hidden
                ? "Bình luận của bạn đã bị quản trị viên ẩn do vi phạm quy định cộng đồng." + detail
                : "Bình luận của bạn đã được quản trị viên khôi phục hiển thị." + detail;
        createTarget(
                author,
                hidden ? NotificationType.COMMENT_HIDDEN : NotificationType.COMMENT_RESTORED,
                hidden ? "Bình luận của bạn đã bị ẩn" : "Bình luận đã được khôi phục hiển thị",
                message,
                targetType,
                targetId);
    }

    @Transactional
    public void notifyReportCreated(ContentReport report) {
        if (report == null) return;
        String targetLabel = switch (report.getTargetType()) {
            case DOCUMENT -> "tài liệu";
            case POST -> "bài viết";
            case COMMENT -> "bình luận tài liệu";
            case POST_COMMENT -> "bình luận bài viết";
            case QUIZ -> "bộ trắc nghiệm";
        };
        String reporterName = report.getReporter() == null ? "Người dùng" : actorName(report.getReporter());
        String reporterId = report.getReporter() == null ? null : report.getReporter().getId();
        userRepository.findActiveStaffWithAnyPermission(
                        List.of("REPORT_VIEW", "REPORT_REVIEW", "REPORT_RESOLVE"))
                .stream()
                .filter(staff -> reporterId == null || !staff.getId().equals(reporterId))
                .forEach(staff -> createTarget(
                        staff,
                        NotificationType.REPORT_CREATED,
                        "Có báo cáo vi phạm mới",
                        reporterName + " vừa báo cáo vi phạm một " + targetLabel + " cần kiểm tra.",
                        "REPORT",
                        report.getId()));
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
        createTarget(recipient, type, title, message, targetType, targetId);
    }

    private void createTarget(User recipient, NotificationType type, String title, String message,
                              String targetType, String targetId) {
        Notification saved = notificationRepository.save(Notification.builder()
                .recipient(recipient)
                .type(type)
                .title(title)
                .message(message)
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
                .targetType(targetType)
                .targetId(targetId)
                .build());
        publish(recipient, saved);
    }

    private void publish(User recipient, Notification saved) {
        if (webSocketHandler == null) return;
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
