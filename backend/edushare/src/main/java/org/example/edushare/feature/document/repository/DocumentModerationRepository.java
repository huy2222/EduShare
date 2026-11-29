package org.example.edushare.feature.document.repository;

import org.example.edushare.feature.document.entity.DocumentModeration;
import org.example.edushare.feature.document.entity.ModerationAction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;

import java.time.LocalDateTime;
import java.util.List;

public interface DocumentModerationRepository extends JpaRepository<DocumentModeration, String> {

    @EntityGraph(attributePaths = {"moderator", "moderator.profile"})
    List<DocumentModeration> findAllByDocumentIdOrderByCreatedAtDesc(String documentId);

    long countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
            ModerationAction action,
            LocalDateTime start,
            LocalDateTime end);
}
