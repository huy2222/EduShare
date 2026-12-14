package org.example.edushare.feature.chat.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.user.entity.User;

import java.time.LocalDateTime;

@Entity
@Table(name = "chat_messages", indexes = {
        @Index(name = "idx_chat_messages_conv_created", columnList = "conversation_id, created_at")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "conversation_id", nullable = false, foreignKey = @ForeignKey(name = "fk_chat_messages_conversation"))
    private Conversation conversation;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", nullable = false, foreignKey = @ForeignKey(name = "fk_chat_messages_sender"))
    private User sender;

    @Enumerated(EnumType.STRING)
    @Column(name = "message_type", nullable = false, length = 30)
    @Builder.Default
    private ChatMessageType messageType = ChatMessageType.TEXT;

    @Column(length = 2000)
    private String content;

    @Column(name = "attachment_object_key", length = 500)
    private String attachmentObjectKey;

    @Column(name = "attachment_content_type", length = 100)
    private String attachmentContentType;

    @Column(name = "attachment_file_name", length = 255)
    private String attachmentFileName;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "shared_document_id", foreignKey = @ForeignKey(name = "fk_chat_messages_document"))
    private Document sharedDocument;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "shared_quiz_id", foreignKey = @ForeignKey(name = "fk_chat_messages_quiz"))
    private Quiz sharedQuiz;

    @Column(name = "recalled_at")
    private LocalDateTime recalledAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public boolean isRecalled() {
        return recalledAt != null;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
        if (messageType == null) {
            messageType = ChatMessageType.TEXT;
        }
    }
}
