package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostComment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface PostCommentRepository extends JpaRepository<PostComment, String> {
    @EntityGraph(attributePaths = {"author", "author.profile"})
    Page<PostComment> findAllByPostIdAndHiddenFalseAndDeletedAtIsNull(String postId, Pageable pageable);

    @EntityGraph(attributePaths = {"author", "author.profile"})
    Page<PostComment> findAllByPostId(String postId, Pageable pageable);

    Optional<PostComment> findByIdAndPostId(String id, String postId);
}
