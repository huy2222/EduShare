package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostCommentLike;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PostCommentLikeRepository extends JpaRepository<PostCommentLike, String> {

    Optional<PostCommentLike> findByCommentIdAndUserId(String commentId, String userId);

    long countByCommentId(String commentId);

    interface Summary {
        String getCommentId();
        long getTotal();
        long getViewerLikes();
    }

    @Query("""
            select l.comment.id as commentId, count(l) as total,
                   sum(case when l.user.id = :userId then 1 else 0 end) as viewerLikes
            from PostCommentLike l
            where l.comment.id in :commentIds
            group by l.comment.id
            """)
    List<Summary> summarize(@Param("commentIds") Collection<String> commentIds, @Param("userId") String userId);
}
