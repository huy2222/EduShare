package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.Post;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PostRepository extends JpaRepository<Post, String> {
}
