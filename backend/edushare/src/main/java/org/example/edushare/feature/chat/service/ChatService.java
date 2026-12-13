package org.example.edushare.feature.chat.service;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.chat.dto.request.SendChatMessageRequest;
import org.example.edushare.feature.chat.dto.response.ChatMessageResponse;
import org.example.edushare.feature.chat.dto.response.ChatPageResponse;
import org.example.edushare.feature.chat.dto.response.ChatPeerResponse;
import org.example.edushare.feature.chat.dto.response.ChatRealtimeEvent;
import org.example.edushare.feature.chat.dto.response.ChatSummaryResponse;
import org.example.edushare.feature.chat.dto.response.ConversationItemResponse;
import org.example.edushare.feature.chat.dto.response.SharedDocumentCard;
import org.example.edushare.feature.chat.dto.response.SharedQuizCard;
import org.example.edushare.feature.chat.entity.ChatMessage;
import org.example.edushare.feature.chat.entity.ChatMessageDeletion;
import org.example.edushare.feature.chat.entity.ChatMessageType;
import org.example.edushare.feature.chat.entity.Conversation;
import org.example.edushare.feature.chat.entity.ConversationParticipant;
import org.example.edushare.feature.chat.entity.ConversationRequestStatus;
import org.example.edushare.feature.chat.repository.ChatMessageDeletionRepository;
import org.example.edushare.feature.chat.repository.ChatMessageRepository;
import org.example.edushare.feature.chat.repository.ConversationParticipantRepository;
import org.example.edushare.feature.chat.repository.ConversationRepository;
import org.example.edushare.feature.chat.websocket.ChatWebSocketHandler;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.repository.QuizRepository;
import org.example.edushare.feature.social.entity.RelationshipStatus;
import org.example.edushare.feature.social.service.FriendshipService;
import org.example.edushare.feature.user.entity.MessagePermission;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.entity.UserStatus;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class ChatService {

    private static final long MAX_CHAT_IMAGE_BYTES = 8L * 1024L * 1024L;
    private static final Set<String> ALLOWED_IMAGE_TYPES = Set.of(
            MediaType.IMAGE_JPEG_VALUE,
            "image/jpg",
            MediaType.IMAGE_PNG_VALUE,
            "image/webp"
    );
    private static final Pattern DOCUMENT_LINK_PATTERN = Pattern.compile("/documents/([0-9a-fA-F-]{36})(?:[/?#\\s]|$)");
    private static final Pattern QUIZ_LINK_PATTERN = Pattern.compile("/quizzes/([0-9a-fA-F-]{36})(?:[/?#\\s]|$)");

    public record AttachmentContent(byte[] bytes, String contentType, String fileName) {}

    private final ConversationRepository conversationRepository;
    private final ConversationParticipantRepository participantRepository;
    private final ChatMessageRepository messageRepository;
    private final ChatMessageDeletionRepository messageDeletionRepository;
    private final UserRepository userRepository;
    private final DocumentRepository documentRepository;
    private final QuizRepository quizRepository;
    private final FriendshipService friendshipService;
    private final R2StorageService storageService;
    private final ChatWebSocketHandler webSocketHandler;

    @Transactional(readOnly = true)
    public ChatSummaryResponse getSummary() {
        User viewer = requireCurrentUser();
        long unreadInbox = participantRepository.sumUnreadCount(viewer.getId(), ConversationRequestStatus.ACCEPTED);
        long pendingRequests = participantRepository.countPendingRequests(viewer.getId(), ConversationRequestStatus.PENDING);
        return new ChatSummaryResponse(unreadInbox, pendingRequests);
    }

    @Transactional
    public ChatPageResponse<ConversationItemResponse> listConversations(String box, String query, int page, int size) {
        User viewer = requireCurrentUser();
        boolean isRequestsBox = "requests".equalsIgnoreCase(box);
        ConversationRequestStatus status = isRequestsBox
                ? ConversationRequestStatus.PENDING
                : ConversationRequestStatus.ACCEPTED;

        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 50));
        Page<ConversationParticipant> rows = participantRepository.findVisibleBox(
                viewer.getId(), status, isRequestsBox, pageable);
        if (rows.isEmpty()) {
            return ChatPageResponse.from(rows.map(ignored -> null));
        }

        List<String> conversationIds = rows.getContent().stream()
                .map(p -> p.getConversation().getId())
                .toList();
        Map<String, ConversationParticipant> peerMap = new HashMap<>();
        participantRepository.findAllByConversationIdInAndUserIdNot(conversationIds, viewer.getId())
                .forEach(peer -> peerMap.put(peer.getConversation().getId(), peer));

        String normalizedQuery = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        List<ConversationItemResponse> items = rows.getContent().stream()
                .map(myPart -> {
                    ConversationParticipant peerPart = peerMap.get(myPart.getConversation().getId());
                    if (peerPart == null) {
                        return null;
                    }
                    // Promote pending message request automatically if users have since become friends.
                    if (myPart.getRequestStatus() == ConversationRequestStatus.PENDING
                            && friendshipService.areFriends(viewer.getId(), peerPart.getUser().getId())) {
                        myPart.setRequestStatus(ConversationRequestStatus.ACCEPTED);
                        participantRepository.save(myPart);
                        if (isRequestsBox) {
                            return null;
                        }
                    }
                    ConversationItemResponse dto = toConversationItem(viewer, myPart, peerPart);
                    if (!normalizedQuery.isEmpty()) {
                        String peerName = dto.peer().fullName() == null ? "" : dto.peer().fullName().toLowerCase(Locale.ROOT);
                        String preview = dto.lastMessagePreview() == null ? "" : dto.lastMessagePreview().toLowerCase(Locale.ROOT);
                        if (!peerName.contains(normalizedQuery) && !preview.contains(normalizedQuery)) {
                            return null;
                        }
                    }
                    return dto;
                })
                .filter(java.util.Objects::nonNull)
                .toList();

        Page<ConversationItemResponse> mappedPage = new PageImpl<>(items, rows.getPageable(), rows.getTotalElements());
        return ChatPageResponse.ofItems(mappedPage, items);
    }

    @Transactional
    public ConversationItemResponse openConversation(String targetUserId) {
        User viewer = requireCurrentUser();
        if (viewer.getId().equals(targetUserId)) {
            throw new AppException(ErrorCode.CHAT_SELF_FORBIDDEN);
        }
        User peer = userRepository.findById(targetUserId)
                .filter(u -> u.getStatus() == UserStatus.ACTIVE)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));

        String pairKey = Conversation.buildPairKey(viewer.getId(), peer.getId());
        Optional<Conversation> existingOpt = conversationRepository.findByPairKey(pairKey);

        if (existingOpt.isPresent()) {
            Conversation conversation = existingOpt.get();
            ConversationParticipant myPart = participantRepository
                    .findByConversationIdAndUserId(conversation.getId(), viewer.getId())
                    .orElseThrow(() -> new AppException(ErrorCode.CHAT_CONVERSATION_NOT_FOUND));
            ConversationParticipant peerPart = participantRepository
                    .findByConversationIdAndUserId(conversation.getId(), peer.getId())
                    .orElseThrow(() -> new AppException(ErrorCode.CHAT_CONVERSATION_NOT_FOUND));

            if (friendshipService.isBlockedBetween(viewer.getId(), peer.getId()) && myPart.getHiddenAt() != null) {
                throw new AppException(ErrorCode.USER_BLOCKED);
            }
            if (myPart.getHiddenAt() != null) {
                if (!friendshipService.areFriends(viewer.getId(), peer.getId())
                        && getMessagePermission(peer) == MessagePermission.FRIENDS_ONLY) {
                    throw new AppException(ErrorCode.CHAT_PERMISSION_DENIED);
                }
                myPart.setHiddenAt(null);
            }
            if (myPart.getRequestStatus() == ConversationRequestStatus.PENDING) {
                myPart.setRequestStatus(ConversationRequestStatus.ACCEPTED);
            }
            participantRepository.save(myPart);
            return toConversationItem(viewer, myPart, peerPart);
        }

        if (friendshipService.isBlockedBetween(viewer.getId(), peer.getId())) {
            throw new AppException(ErrorCode.USER_BLOCKED);
        }
        boolean friends = friendshipService.areFriends(viewer.getId(), peer.getId());
        if (!friends && getMessagePermission(peer) == MessagePermission.FRIENDS_ONLY) {
            throw new AppException(ErrorCode.CHAT_PERMISSION_DENIED);
        }

        Conversation conversation = conversationRepository.saveAndFlush(Conversation.builder()
                .pairKey(pairKey)
                .build());
        ConversationParticipant myPart = participantRepository.saveAndFlush(ConversationParticipant.builder()
                .conversation(conversation)
                .user(viewer)
                .requestStatus(ConversationRequestStatus.ACCEPTED)
                .build());
        ConversationParticipant peerPart = participantRepository.saveAndFlush(ConversationParticipant.builder()
                .conversation(conversation)
                .user(peer)
                .requestStatus(friends ? ConversationRequestStatus.ACCEPTED : ConversationRequestStatus.PENDING)
                .build());

        return toConversationItem(viewer, myPart, peerPart);
    }

    @Transactional
    public ChatPageResponse<ChatMessageResponse> listMessages(String conversationId, int page, int size) {
        User viewer = requireCurrentUser();
        ParticipantPair pair = requireParticipantPair(conversationId, viewer.getId());
        ConversationParticipant myPart = pair.myPart();
        ConversationParticipant peerPart = pair.peerPart();

        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 50));
        Page<ChatMessage> rows = messageRepository.findPageForParticipant(
                conversationId, myPart.getClearedBefore(), viewer.getId(), pageable);

        if (myPart.getRequestStatus() == ConversationRequestStatus.ACCEPTED && myPart.getUnreadCount() > 0) {
            markParticipantRead(myPart, peerPart, rows.getContent().isEmpty() ? null : rows.getContent().get(0).getId());
        }

        return ChatPageResponse.from(rows.map(msg -> ChatMessageResponse.from(msg, viewer.getId())));
    }

    @Transactional
    public ChatMessageResponse sendMessage(String conversationId, SendChatMessageRequest request) {
        User viewer = requireCurrentUser();
        ParticipantPair pair = requireParticipantPair(conversationId, viewer.getId());
        ConversationParticipant myPart = pair.myPart();
        ConversationParticipant peerPart = pair.peerPart();
        Conversation conversation = myPart.getConversation();
        User peer = peerPart.getUser();

        ensureCanSend(viewer, peer, myPart, peerPart);

        String trimmedContent = request.content() == null ? null : request.content().trim();
        if (!StringUtils.hasText(trimmedContent)) {
            trimmedContent = null;
        }

        String docId = StringUtils.hasText(request.sharedDocumentId()) ? request.sharedDocumentId().trim() : null;
        String quizId = StringUtils.hasText(request.sharedQuizId()) ? request.sharedQuizId().trim() : null;

        if (docId == null && quizId == null && trimmedContent != null) {
            docId = extractFirstGroup(DOCUMENT_LINK_PATTERN, trimmedContent);
            if (docId == null) {
                quizId = extractFirstGroup(QUIZ_LINK_PATTERN, trimmedContent);
            }
        }

        boolean explicitDoc = StringUtils.hasText(request.sharedDocumentId());
        boolean explicitQuiz = StringUtils.hasText(request.sharedQuizId());

        Document sharedDoc = resolveSharedDocument(docId, explicitDoc);
        Quiz sharedQuiz = resolveSharedQuiz(quizId, explicitQuiz);

        if (trimmedContent == null && sharedDoc == null && sharedQuiz == null) {
            throw new AppException(ErrorCode.CHAT_MESSAGE_EMPTY);
        }

        ChatMessageType type = sharedDoc != null
                ? ChatMessageType.DOCUMENT_SHARE
                : sharedQuiz != null ? ChatMessageType.QUIZ_SHARE : ChatMessageType.TEXT;

        ChatMessage saved = messageRepository.saveAndFlush(ChatMessage.builder()
                .conversation(conversation)
                .sender(viewer)
                .messageType(type)
                .content(trimmedContent)
                .sharedDocument(sharedDoc)
                .sharedQuiz(sharedQuiz)
                .build());

        String preview = buildPreview(saved);
        updateConversationAfterSend(conversation, saved, viewer, myPart, peerPart, preview);
        publishMessageEvents(viewer, peer, conversation.getId(), saved);
        return ChatMessageResponse.from(saved, viewer.getId());
    }

    @Transactional
    public ChatMessageResponse sendImageMessage(String conversationId, MultipartFile file, String caption) {
        User viewer = requireCurrentUser();
        ParticipantPair pair = requireParticipantPair(conversationId, viewer.getId());
        ConversationParticipant myPart = pair.myPart();
        ConversationParticipant peerPart = pair.peerPart();
        Conversation conversation = myPart.getConversation();
        User peer = peerPart.getUser();

        ensureCanSend(viewer, peer, myPart, peerPart);
        validateChatImage(file);

        String objectKey;
        try {
            objectKey = storageService.uploadChatImage(file);
        } catch (IOException ex) {
            throw new AppException(ErrorCode.UNCATEGORIED_EXCEPTION);
        }

        String trimmedCaption = caption == null ? null : caption.trim();
        if (!StringUtils.hasText(trimmedCaption)) {
            trimmedCaption = null;
        }

        ChatMessage saved = messageRepository.saveAndFlush(ChatMessage.builder()
                .conversation(conversation)
                .sender(viewer)
                .messageType(ChatMessageType.IMAGE)
                .content(trimmedCaption)
                .attachmentObjectKey(objectKey)
                .attachmentContentType(file.getContentType())
                .attachmentFileName(file.getOriginalFilename())
                .build());

        updateConversationAfterSend(conversation, saved, viewer, myPart, peerPart, buildPreview(saved));
        publishMessageEvents(viewer, peer, conversation.getId(), saved);
        return ChatMessageResponse.from(saved, viewer.getId());
    }

    @Transactional
    public void markRead(String conversationId) {
        User viewer = requireCurrentUser();
        ParticipantPair pair = requireParticipantPair(conversationId, viewer.getId());
        ConversationParticipant myPart = pair.myPart();
        if (myPart.getRequestStatus() == ConversationRequestStatus.PENDING) {
            return;
        }
        String latestId = messageRepository.findTopByConversationIdOrderByCreatedAtDescIdDesc(conversationId)
                .map(ChatMessage::getId)
                .orElse(myPart.getLastReadMessageId());
        markParticipantRead(myPart, pair.peerPart(), latestId);
    }

    @Transactional
    public ConversationItemResponse acceptRequest(String conversationId) {
        User viewer = requireCurrentUser();
        ParticipantPair pair = requireParticipantPair(conversationId, viewer.getId());
        ConversationParticipant myPart = pair.myPart();
        ConversationParticipant peerPart = pair.peerPart();

        if (friendshipService.isBlockedBetween(viewer.getId(), peerPart.getUser().getId())) {
            throw new AppException(ErrorCode.USER_BLOCKED);
        }

        myPart.setRequestStatus(ConversationRequestStatus.ACCEPTED);
        myPart.setHiddenAt(null);
        myPart.setUnreadCount(0);
        LocalDateTime now = LocalDateTime.now();
        myPart.setLastReadAt(now);
        myPart.setLastReadMessageId(myPart.getConversation().getLastMessageId());
        participantRepository.saveAndFlush(myPart);

        publishAfterCommit(peerPart.getUser().getEmail(),
                new ChatRealtimeEvent("REQUEST_ACCEPTED", conversationId, null, viewer.getId(), now));
        return toConversationItem(viewer, myPart, peerPart);
    }

    @Transactional
    public void deleteConversationForMe(String conversationId) {
        User viewer = requireCurrentUser();
        ParticipantPair pair = requireParticipantPair(conversationId, viewer.getId());
        ConversationParticipant myPart = pair.myPart();
        LocalDateTime now = LocalDateTime.now();
        myPart.setHiddenAt(now);
        myPart.setClearedBefore(now);
        myPart.setUnreadCount(0);
        participantRepository.saveAndFlush(myPart);
    }

    @Transactional
    public ChatMessageResponse recallMessage(String messageId) {
        User viewer = requireCurrentUser();
        ChatMessage message = messageRepository.findDetailedById(messageId)
                .orElseThrow(() -> new AppException(ErrorCode.CHAT_MESSAGE_NOT_FOUND));
        if (!message.getSender().getId().equals(viewer.getId())) {
            throw new AppException(ErrorCode.CHAT_MESSAGE_FORBIDDEN);
        }
        Conversation conversation = message.getConversation();
        ParticipantPair pair = requireParticipantPair(conversation.getId(), viewer.getId());

        if (!message.isRecalled()) {
            message.setRecalledAt(LocalDateTime.now());
            message.setContent(null);
            message.setSharedDocument(null);
            message.setSharedQuiz(null);
            String oldKey = message.getAttachmentObjectKey();
            message.setAttachmentObjectKey(null);
            message.setAttachmentContentType(null);
            message.setAttachmentFileName(null);
            messageRepository.saveAndFlush(message);

            if (oldKey != null) {
                try {
                    storageService.delete(oldKey);
                } catch (RuntimeException ignored) {
                    // Do not fail recall if object was already removed.
                }
            }
            if (message.getId().equals(conversation.getLastMessageId())) {
                conversation.setLastMessagePreview("Tin nhắn đã được thu hồi");
                conversationRepository.save(conversation);
            }

            User peer = pair.peerPart().getUser();
            publishAfterCommit(peer.getEmail(), new ChatRealtimeEvent(
                    "MESSAGE_RECALLED", conversation.getId(),
                    ChatMessageResponse.from(message, peer.getId()), viewer.getId(), null));
            publishAfterCommit(viewer.getEmail(), new ChatRealtimeEvent(
                    "MESSAGE_RECALLED", conversation.getId(),
                    ChatMessageResponse.from(message, viewer.getId()), viewer.getId(), null));
        }

        return ChatMessageResponse.from(message, viewer.getId());
    }

    @Transactional
    public ChatMessageResponse removeMessageForMe(String messageId) {
        User viewer = requireCurrentUser();
        ChatMessage message = messageRepository.findDetailedById(messageId)
                .orElseThrow(() -> new AppException(ErrorCode.CHAT_MESSAGE_NOT_FOUND));
        Conversation conversation = message.getConversation();
        requireParticipantPair(conversation.getId(), viewer.getId());

        if (!messageDeletionRepository.existsByMessageIdAndUserId(messageId, viewer.getId())) {
            messageDeletionRepository.saveAndFlush(ChatMessageDeletion.builder()
                    .message(message)
                    .user(viewer)
                    .build());
        }

        ChatMessageResponse response = ChatMessageResponse.from(message, viewer.getId());
        publishAfterCommit(viewer.getEmail(), new ChatRealtimeEvent(
                "MESSAGE_REMOVED_FOR_ME", conversation.getId(), response, viewer.getId(), null));
        return response;
    }

    @Transactional(readOnly = true)
    public AttachmentContent getAttachment(String messageId) {
        User viewer = requireCurrentUser();
        ChatMessage message = messageRepository.findDetailedById(messageId)
                .orElseThrow(() -> new AppException(ErrorCode.CHAT_MESSAGE_NOT_FOUND));
        requireParticipantPair(message.getConversation().getId(), viewer.getId());
        if (message.isRecalled() || !StringUtils.hasText(message.getAttachmentObjectKey())) {
            throw new AppException(ErrorCode.CHAT_MESSAGE_NOT_FOUND);
        }
        var objectBytes = storageService.getChatImageBytes(message.getAttachmentObjectKey());
        String contentType = StringUtils.hasText(message.getAttachmentContentType())
                ? message.getAttachmentContentType()
                : MediaType.APPLICATION_OCTET_STREAM_VALUE;
        String fileName = StringUtils.hasText(message.getAttachmentFileName())
                ? message.getAttachmentFileName()
                : "chat-image";
        return new AttachmentContent(objectBytes.asByteArray(), contentType, fileName);
    }

    private void ensureCanSend(
            User viewer,
            User peer,
            ConversationParticipant myPart,
            ConversationParticipant peerPart
    ) {
        if (friendshipService.isBlockedBetween(viewer.getId(), peer.getId())) {
            throw new AppException(ErrorCode.USER_BLOCKED);
        }
        boolean friends = friendshipService.areFriends(viewer.getId(), peer.getId());
        if (friends) {
            if (myPart.getRequestStatus() == ConversationRequestStatus.PENDING) {
                myPart.setRequestStatus(ConversationRequestStatus.ACCEPTED);
            }
            if (peerPart.getRequestStatus() == ConversationRequestStatus.PENDING) {
                peerPart.setRequestStatus(ConversationRequestStatus.ACCEPTED);
            }
            return;
        }
        if (myPart.getRequestStatus() == ConversationRequestStatus.PENDING) {
            throw new AppException(ErrorCode.CHAT_REQUEST_PENDING);
        }
        if (getMessagePermission(peer) == MessagePermission.FRIENDS_ONLY) {
            throw new AppException(ErrorCode.CHAT_PERMISSION_DENIED);
        }
    }

    private void updateConversationAfterSend(
            Conversation conversation,
            ChatMessage saved,
            User sender,
            ConversationParticipant myPart,
            ConversationParticipant peerPart,
            String preview
    ) {
        LocalDateTime now = saved.getCreatedAt();
        conversation.setLastMessageId(saved.getId());
        conversation.setLastMessagePreview(preview);
        conversation.setLastMessageSenderId(sender.getId());
        conversation.setLastMessageAt(now);
        conversationRepository.save(conversation);

        myPart.setHiddenAt(null);
        myPart.setUnreadCount(0);
        myPart.setLastReadMessageId(saved.getId());
        myPart.setLastReadAt(now);
        participantRepository.save(myPart);

        peerPart.setHiddenAt(null);
        peerPart.setUnreadCount(peerPart.getUnreadCount() + 1);
        participantRepository.save(peerPart);
    }

    private void markParticipantRead(
            ConversationParticipant myPart,
            ConversationParticipant peerPart,
            String latestMessageId
    ) {
        boolean hadUnread = myPart.getUnreadCount() > 0;
        LocalDateTime now = LocalDateTime.now();
        myPart.setUnreadCount(0);
        if (latestMessageId != null) {
            myPart.setLastReadMessageId(latestMessageId);
        }
        myPart.setLastReadAt(now);
        participantRepository.save(myPart);
        if (hadUnread) {
            publishAfterCommit(peerPart.getUser().getEmail(), new ChatRealtimeEvent(
                    "MESSAGE_READ", myPart.getConversation().getId(), null, myPart.getUser().getId(), now));
        }
    }

    private void publishMessageEvents(User sender, User peer, String conversationId, ChatMessage saved) {
        ChatMessageResponse forPeer = ChatMessageResponse.from(saved, peer.getId());
        ChatMessageResponse forSender = ChatMessageResponse.from(saved, sender.getId());
        publishAfterCommit(peer.getEmail(), new ChatRealtimeEvent("MESSAGE_CREATED", conversationId, forPeer, sender.getId(), null));
        publishAfterCommit(sender.getEmail(), new ChatRealtimeEvent("MESSAGE_CREATED", conversationId, forSender, sender.getId(), null));
    }

    private void publishAfterCommit(String recipientEmail, ChatRealtimeEvent event) {
        Runnable task = () -> webSocketHandler.send(recipientEmail, event);
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    task.run();
                }
            });
        } else {
            task.run();
        }
    }

    private Document resolveSharedDocument(String docId, boolean strict) {
        if (!StringUtils.hasText(docId)) {
            return null;
        }
        Optional<Document> opt = documentRepository.findById(docId);
        if (opt.isEmpty() || !SharedDocumentCard.isAvailable(opt.get())) {
            if (strict) {
                throw new AppException(ErrorCode.CHAT_SHARED_RESOURCE_INVALID);
            }
            return null;
        }
        return opt.get();
    }

    private Quiz resolveSharedQuiz(String quizId, boolean strict) {
        if (!StringUtils.hasText(quizId)) {
            return null;
        }
        Optional<Quiz> opt = quizRepository.findDetailedById(quizId, QuizStatus.DELETED);
        if (opt.isEmpty() || !SharedQuizCard.isAvailable(opt.get())) {
            if (strict) {
                throw new AppException(ErrorCode.CHAT_SHARED_RESOURCE_INVALID);
            }
            return null;
        }
        return opt.get();
    }

    private void validateChatImage(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.CHAT_IMAGE_INVALID);
        }
        if (file.getSize() > MAX_CHAT_IMAGE_BYTES) {
            throw new AppException(ErrorCode.CHAT_IMAGE_TOO_LARGE);
        }
        String contentType = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        if (!ALLOWED_IMAGE_TYPES.contains(contentType)) {
            throw new AppException(ErrorCode.CHAT_IMAGE_INVALID);
        }
    }

    private ConversationItemResponse toConversationItem(
            User viewer,
            ConversationParticipant myPart,
            ConversationParticipant peerPart
    ) {
        Conversation conv = myPart.getConversation();
        User peer = peerPart.getUser();
        RelationshipStatus relationship = friendshipService.resolveRelationship(viewer.getId(), peer.getId());
        boolean blockedByMe = relationship == RelationshipStatus.BLOCKED_BY_ME;
        boolean blockedByPeer = relationship == RelationshipStatus.BLOCKED_BY_THEM;
        boolean friends = relationship == RelationshipStatus.FRIENDS;
        boolean pendingSelf = myPart.getRequestStatus() == ConversationRequestStatus.PENDING;

        boolean canSend = true;
        String cannotSendReason = null;
        if (blockedByMe) {
            canSend = false;
            cannotSendReason = "Bạn đã chặn người dùng này. Hãy bỏ chặn để tiếp tục nhắn tin.";
        } else if (blockedByPeer) {
            canSend = false;
            cannotSendReason = "Bạn không thể gửi tin nhắn cho người dùng này.";
        } else if (pendingSelf) {
            canSend = false;
            cannotSendReason = "Hãy chấp nhận tin nhắn chờ để trả lời.";
        } else if (!friends && getMessagePermission(peer) == MessagePermission.FRIENDS_ONLY) {
            canSend = false;
            cannotSendReason = "Người dùng này chỉ nhận tin nhắn từ bạn bè.";
        }

        LocalDateTime peerLastReadAt = peerPart.getRequestStatus() == ConversationRequestStatus.ACCEPTED
                ? peerPart.getLastReadAt()
                : null;

        String lastPreview = conv.getLastMessagePreview();
        String lastSenderId = conv.getLastMessageSenderId();
        LocalDateTime lastAt = conv.getLastMessageAt();

        if (conv.getLastMessageId() != null
                && messageDeletionRepository.existsByMessageIdAndUserId(conv.getLastMessageId(), viewer.getId())) {
            Page<ChatMessage> visibleTop = messageRepository.findPageForParticipant(
                    conv.getId(), myPart.getClearedBefore(), viewer.getId(), PageRequest.of(0, 1));
            if (visibleTop.isEmpty()) {
                lastPreview = null;
                lastSenderId = null;
                lastAt = conv.getUpdatedAt();
            } else {
                ChatMessage latest = visibleTop.getContent().get(0);
                lastPreview = latest.isRecalled() ? "Tin nhắn đã được thu hồi" : buildPreview(latest);
                lastSenderId = latest.getSender().getId();
                lastAt = latest.getCreatedAt();
            }
        }

        return new ConversationItemResponse(
                conv.getId(),
                ChatPeerResponse.from(peer, relationship),
                myPart.getRequestStatus(),
                peerPart.getRequestStatus(),
                myPart.getUnreadCount(),
                lastPreview,
                lastSenderId,
                lastAt,
                peerLastReadAt,
                canSend,
                cannotSendReason,
                blockedByMe,
                blockedByPeer
        );
    }

    private MessagePermission getMessagePermission(User user) {
        if (user.getProfile() == null || user.getProfile().getMessagePermission() == null) {
            return MessagePermission.EVERYONE;
        }
        return user.getProfile().getMessagePermission();
    }

    private String buildPreview(ChatMessage message) {
        if (StringUtils.hasText(message.getContent())) {
            String text = message.getContent().trim();
            return text.length() > 140 ? text.substring(0, 140) + "…" : text;
        }
        if (message.getMessageType() == ChatMessageType.IMAGE) {
            return "[Hình ảnh]";
        }
        if (message.getMessageType() == ChatMessageType.DOCUMENT_SHARE) {
            return "[Tài liệu chia sẻ]";
        }
        if (message.getMessageType() == ChatMessageType.QUIZ_SHARE) {
            return "[Bộ Quiz chia sẻ]";
        }
        return "Tin nhắn mới";
    }

    private String extractFirstGroup(Pattern pattern, String input) {
        Matcher matcher = pattern.matcher(input);
        return matcher.find() ? matcher.group(1) : null;
    }

    private ParticipantPair requireParticipantPair(String conversationId, String viewerId) {
        ConversationParticipant myPart = participantRepository.findByConversationIdAndUserId(conversationId, viewerId)
                .orElseThrow(() -> new AppException(ErrorCode.CHAT_CONVERSATION_NOT_FOUND));
        List<ConversationParticipant> all = participantRepository.findAllByConversationId(conversationId);
        ConversationParticipant peerPart = all.stream()
                .filter(p -> !p.getUser().getId().equals(viewerId))
                .findFirst()
                .orElseThrow(() -> new AppException(ErrorCode.CHAT_CONVERSATION_NOT_FOUND));
        return new ParticipantPair(myPart, peerPart);
    }

    private record ParticipantPair(ConversationParticipant myPart, ConversationParticipant peerPart) {}

    private User requireCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }
}
