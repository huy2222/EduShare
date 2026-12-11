package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostActivityEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PostActivityEventRepository extends JpaRepository<PostActivityEvent, String> {
    List<PostActivityEvent> findAllByPostIdOrderByCreatedAtDesc(String postId);
}
