package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostVersionDocument;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PostVersionDocumentRepository extends JpaRepository<PostVersionDocument, String> {
    void deleteAllByPostVersionId(String postVersionId);
}
