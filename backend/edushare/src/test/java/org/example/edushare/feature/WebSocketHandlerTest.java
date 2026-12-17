package org.example.edushare.feature;

import org.example.edushare.feature.chat.dto.response.ChatRealtimeEvent;
import org.example.edushare.feature.chat.websocket.ChatWebSocketHandler;
import org.example.edushare.feature.notification.dto.NotificationResponse;
import org.example.edushare.feature.notification.websocket.NotificationWebSocketHandler;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WebSocketHandlerTest {
    private final JsonMapper mapper = JsonMapper.builder().build();
    private final ChatWebSocketHandler chat = new ChatWebSocketHandler(mapper);
    private final NotificationWebSocketHandler notifications = new NotificationWebSocketHandler(mapper);
    private final LocalDateTime timestamp = LocalDateTime.of(2026, 1, 2, 3, 4, 5);

    private WebSocketSession connected(String name) {
        WebSocketSession session = mock(WebSocketSession.class);
        when(session.getPrincipal()).thenReturn(() -> name);
        when(session.isOpen()).thenReturn(true);
        return session;
    }

    @Test
    void rejectsAnonymousConnections() throws Exception {
        WebSocketSession first = mock(WebSocketSession.class);
        WebSocketSession second = mock(WebSocketSession.class);
        chat.afterConnectionEstablished(first);
        notifications.afterConnectionEstablished(second);
        CloseStatus denied = CloseStatus.NOT_ACCEPTABLE.withReason("Authentication required");
        verify(first).close(denied);
        verify(second).close(denied);
    }

    @Test
    void sendsChatJsonOnlyToConnectedRecipient() throws Exception {
        WebSocketSession first = connected("first");
        WebSocketSession second = connected("second");
        chat.afterConnectionEstablished(first);
        chat.afterConnectionEstablished(second);
        ChatRealtimeEvent event = new ChatRealtimeEvent("READ", "thread", null, "actor", timestamp);
        chat.send("first", event);
        chat.afterConnectionClosed(first, CloseStatus.NORMAL);
        chat.send("first", event);

        ArgumentCaptor<TextMessage> text = ArgumentCaptor.forClass(TextMessage.class);
        verify(first).sendMessage(text.capture());
        verify(second, never()).sendMessage(org.mockito.ArgumentMatchers.any());
        assertThat(mapper.readValue(text.getValue().getPayload(), ChatRealtimeEvent.class)).isEqualTo(event);
    }

    @Test
    void preservesVietnameseNotificationAndTimestamp() throws Exception {
        WebSocketSession session = connected("recipient");
        notifications.afterConnectionEstablished(session);
        NotificationResponse event = new NotificationResponse("id", null, "Tài liệu", "Đã duyệt",
                "doc", null, "actor", "DOCUMENT", "doc", false, timestamp);
        notifications.send("recipient", event);
        ArgumentCaptor<TextMessage> text = ArgumentCaptor.forClass(TextMessage.class);
        verify(session).sendMessage(text.capture());
        assertThat(mapper.readValue(text.getValue().getPayload(), NotificationResponse.class)).isEqualTo(event);
    }
}
