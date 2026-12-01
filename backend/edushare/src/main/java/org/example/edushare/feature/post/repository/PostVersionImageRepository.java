package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostVersionImage;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PostVersionImageRepository extends JpaRepository<PostVersionImage, String> {
    void deleteAllByPostVersionId(String postVersionId);
}
