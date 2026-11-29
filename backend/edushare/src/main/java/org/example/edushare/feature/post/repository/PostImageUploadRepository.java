package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostImageUpload;
import org.example.edushare.feature.post.entity.PostImageUploadStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PostImageUploadRepository extends JpaRepository<PostImageUpload, String> {
    Optional<PostImageUpload> findByIdAndOwnerIdAndStatus(String id, String ownerId, PostImageUploadStatus status);
}
