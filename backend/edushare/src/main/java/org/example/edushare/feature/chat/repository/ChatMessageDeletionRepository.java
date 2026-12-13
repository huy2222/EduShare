package org.example.edushare.feature.chat.repository;

import org.example.edushare.feature.chat.entity.ChatMessageDeletion;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatMessageDeletionRepository extends JpaRepository<ChatMessageDeletion, String> {

    boolean existsByMessageIdAndUserId(String messageId, String userId);
}
