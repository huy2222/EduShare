package org.example.edushare.feature.chat.repository;

import org.example.edushare.feature.chat.entity.ChatMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, String> {

    @EntityGraph(attributePaths = {
            "sender", "sender.profile",
            "sharedDocument", "sharedDocument.publishedVersion", "sharedDocument.publishedVersion.subject",
            "sharedDocument.latestVersion", "sharedDocument.latestVersion.subject",
            "sharedQuiz", "sharedQuiz.subject"
    })
    @Query("""
            select m from ChatMessage m
            where m.conversation.id = :conversationId
              and (:clearedBefore is null or m.createdAt > :clearedBefore)
              and not exists (
                  select 1 from ChatMessageDeletion d
                  where d.message.id = m.id and d.user.id = :viewerId
              )
            order by m.createdAt desc, m.id desc
            """)
    Page<ChatMessage> findPageForParticipant(
            @Param("conversationId") String conversationId,
            @Param("clearedBefore") LocalDateTime clearedBefore,
            @Param("viewerId") String viewerId,
            Pageable pageable);

    @EntityGraph(attributePaths = {
            "conversation",
            "sender", "sender.profile",
            "sharedDocument", "sharedDocument.publishedVersion", "sharedDocument.publishedVersion.subject",
            "sharedDocument.latestVersion", "sharedDocument.latestVersion.subject",
            "sharedQuiz", "sharedQuiz.subject"
    })
    @Query("select m from ChatMessage m where m.id = :id")
    Optional<ChatMessage> findDetailedById(@Param("id") String id);

    Optional<ChatMessage> findTopByConversationIdOrderByCreatedAtDescIdDesc(String conversationId);
}
