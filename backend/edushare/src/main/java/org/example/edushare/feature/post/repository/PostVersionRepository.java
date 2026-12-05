package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostVersion;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PostVersionRepository extends JpaRepository<PostVersion, String> {
    java.util.List<PostVersion> findAllByPostIdOrderByVersionNumberDesc(String postId);
    java.util.List<PostVersion> findAllByStatus(org.example.edushare.feature.post.entity.PostVersionStatus status);
}
