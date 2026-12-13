package org.example.edushare.feature.chat.repository;

import org.example.edushare.feature.chat.entity.ConversationParticipant;
import org.example.edushare.feature.chat.entity.ConversationRequestStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ConversationParticipantRepository extends JpaRepository<ConversationParticipant, String> {

    @EntityGraph(attributePaths = {"conversation", "user", "user.profile"})
    Optional<ConversationParticipant> findByConversationIdAndUserId(String conversationId, String userId);

    @EntityGraph(attributePaths = {"user", "user.profile", "user.profile.major", "user.profile.major.faculty"})
    List<ConversationParticipant> findAllByConversationId(String conversationId);

    @EntityGraph(attributePaths = {"user", "user.profile", "user.profile.major", "user.profile.major.faculty"})
    List<ConversationParticipant> findAllByConversationIdInAndUserIdNot(Collection<String> conversationIds, String userId);

    @EntityGraph(attributePaths = {"conversation", "user", "user.profile"})
    @Query("""
            select p from ConversationParticipant p
            join p.conversation c
            where p.user.id = :userId
              and p.requestStatus = :status
              and p.hiddenAt is null
              and (:requireMessage = false or c.lastMessageAt is not null)
            order by coalesce(c.lastMessageAt, c.createdAt) desc, c.id desc
            """)
    Page<ConversationParticipant> findVisibleBox(
            @Param("userId") String userId,
            @Param("status") ConversationRequestStatus status,
            @Param("requireMessage") boolean requireMessage,
            Pageable pageable);

    @Query("""
            select coalesce(sum(p.unreadCount), 0) from ConversationParticipant p
            where p.user.id = :userId
              and p.requestStatus = :status
              and p.hiddenAt is null
            """)
    long sumUnreadCount(
            @Param("userId") String userId,
            @Param("status") ConversationRequestStatus status);

    @Query("""
            select count(p) from ConversationParticipant p
            join p.conversation c
            where p.user.id = :userId
              and p.requestStatus = :status
              and p.hiddenAt is null
              and c.lastMessageAt is not null
            """)
    long countPendingRequests(
            @Param("userId") String userId,
            @Param("status") ConversationRequestStatus status);
}
