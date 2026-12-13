package org.example.edushare.feature.chat.repository;

import org.example.edushare.feature.chat.entity.Conversation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ConversationRepository extends JpaRepository<Conversation, String> {
    Optional<Conversation> findByPairKey(String pairKey);
}
