package org.example.edushare.feature.chat.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.chat.dto.request.OpenConversationRequest;
import org.example.edushare.feature.chat.dto.request.SendChatMessageRequest;
import org.example.edushare.feature.chat.dto.response.ChatMessageResponse;
import org.example.edushare.feature.chat.dto.response.ChatPageResponse;
import org.example.edushare.feature.chat.dto.response.ChatSummaryResponse;
import org.example.edushare.feature.chat.dto.response.ConversationItemResponse;
import org.example.edushare.feature.chat.service.ChatService;
import org.example.edushare.feature.chat.service.ChatService.AttachmentContent;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.time.Duration;

@RestController
@RequestMapping("/api/v1/messages")
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;

    @GetMapping("/summary")
    public ApiResponse<ChatSummaryResponse> summary() {
        return ApiResponse.<ChatSummaryResponse>builder()
                .result(chatService.getSummary())
                .build();
    }

    @GetMapping("/conversations")
    public ApiResponse<ChatPageResponse<ConversationItemResponse>> listConversations(
            @RequestParam(defaultValue = "inbox") String box,
            @RequestParam(defaultValue = "") String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.<ChatPageResponse<ConversationItemResponse>>builder()
                .result(chatService.listConversations(box, query, page, size))
                .build();
    }

    @PostMapping("/conversations")
    public ApiResponse<ConversationItemResponse> openConversation(
            @Valid @RequestBody OpenConversationRequest request
    ) {
        return ApiResponse.<ConversationItemResponse>builder()
                .result(chatService.openConversation(request.targetUserId()))
                .build();
    }

    @GetMapping("/conversations/{conversationId}/messages")
    public ApiResponse<ChatPageResponse<ChatMessageResponse>> listMessages(
            @PathVariable String conversationId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size
    ) {
        return ApiResponse.<ChatPageResponse<ChatMessageResponse>>builder()
                .result(chatService.listMessages(conversationId, page, size))
                .build();
    }

    @PostMapping("/conversations/{conversationId}/messages")
    public ApiResponse<ChatMessageResponse> sendMessage(
            @PathVariable String conversationId,
            @Valid @RequestBody SendChatMessageRequest request
    ) {
        return ApiResponse.<ChatMessageResponse>builder()
                .result(chatService.sendMessage(conversationId, request))
                .build();
    }

    @PostMapping(value = "/conversations/{conversationId}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ChatMessageResponse> sendImageMessage(
            @PathVariable String conversationId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "caption", required = false) String caption
    ) {
        return ApiResponse.<ChatMessageResponse>builder()
                .result(chatService.sendImageMessage(conversationId, file, caption))
                .build();
    }

    @PutMapping("/conversations/{conversationId}/read")
    public ApiResponse<Void> markRead(@PathVariable String conversationId) {
        chatService.markRead(conversationId);
        return ApiResponse.<Void>builder().message("Đã đánh dấu đã đọc.").build();
    }

    @PostMapping("/conversations/{conversationId}/accept")
    public ApiResponse<ConversationItemResponse> acceptRequest(@PathVariable String conversationId) {
        return ApiResponse.<ConversationItemResponse>builder()
                .result(chatService.acceptRequest(conversationId))
                .message("Đã chấp nhận tin nhắn.")
                .build();
    }

    @DeleteMapping("/conversations/{conversationId}")
    public ApiResponse<Void> deleteConversation(@PathVariable String conversationId) {
        chatService.deleteConversationForMe(conversationId);
        return ApiResponse.<Void>builder().message("Đã xóa đoạn chat.").build();
    }

    @DeleteMapping("/{messageId}")
    public ApiResponse<ChatMessageResponse> removeMessage(
            @PathVariable String messageId,
            @RequestParam(defaultValue = "EVERYONE") String scope
    ) {
        if ("SELF".equalsIgnoreCase(scope)) {
            return ApiResponse.<ChatMessageResponse>builder()
                    .result(chatService.removeMessageForMe(messageId))
                    .message("Đã gỡ tin nhắn ở phía bạn.")
                    .build();
        }
        return ApiResponse.<ChatMessageResponse>builder()
                .result(chatService.recallMessage(messageId))
                .message("Đã thu hồi tin nhắn với mọi người.")
                .build();
    }

    @GetMapping("/{messageId}/attachment")
    public ResponseEntity<byte[]> attachment(@PathVariable String messageId) {
        AttachmentContent file = chatService.getAttachment(messageId);
        String disposition = ContentDisposition.inline()
                .filename(file.fileName(), StandardCharsets.UTF_8)
                .build()
                .toString();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePrivate())
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                .contentType(MediaType.parseMediaType(file.contentType()))
                .body(file.bytes());
    }
}
