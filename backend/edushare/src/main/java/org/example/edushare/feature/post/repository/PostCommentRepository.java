package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostComment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Queue;
import java.util.Set;

public interface PostCommentRepository extends JpaRepository<PostComment, String> {

    @EntityGraph(attributePaths = {"author", "author.profile"})
    Page<PostComment> findAllByPostIdAndHiddenFalseAndDeletedAtIsNull(String postId, Pageable pageable);

    @EntityGraph(attributePaths = {"author", "author.profile"})
    Page<PostComment> findAllByPostId(String postId, Pageable pageable);

    Optional<PostComment> findByIdAndPostId(String id, String postId);

    @EntityGraph(attributePaths = {"author", "author.profile"})
    @Query("""
            select c from PostComment c
            where c.post.id = :postId
              and c.parent is null
              and c.hidden = false
              and c.deletedAt is null
            """)
    Page<PostComment> findRootComments(@Param("postId") String postId, Pageable pageable);

    @EntityGraph(attributePaths = {"author", "author.profile", "parent", "parent.author", "parent.author.profile"})
    @Query("""
            select c from PostComment c
            where c.post.id = :postId
              and c.parent.id = :parentId
              and c.hidden = false
              and c.deletedAt is null
              and c.parent.hidden = false
              and c.parent.deletedAt is null
            """)
    Page<PostComment> findChildComments(
            @Param("postId") String postId,
            @Param("parentId") String parentId,
            Pageable pageable);

    @EntityGraph(attributePaths = {
            "author", "author.profile",
            "post", "post.author", "post.author.profile",
            "post.publishedVersion", "post.latestVersion",
            "parent", "parent.author", "parent.author.profile"
    })
    @Query("select c from PostComment c where c.id = :id")
    Optional<PostComment> findDetailedById(@Param("id") String id);

    Optional<PostComment> findByIdAndPostIdAndHiddenFalseAndDeletedAtIsNull(String id, String postId);

    List<PostComment> findAllByParentIdInAndDeletedAtIsNull(Collection<String> parentIds);

    interface ReplyCount {
        String getParentId();
        long getTotal();
    }

    @Query("""
            select c.parent.id as parentId, count(c) as total
            from PostComment c
            where c.parent.id in :parentIds
              and c.hidden = false
              and c.deletedAt is null
            group by c.parent.id
            """)
    List<ReplyCount> countVisibleReplies(@Param("parentIds") Collection<String> parentIds);

    long countByPostIdAndHiddenFalseAndDeletedAtIsNull(String postId);

    interface VisibleCommentRef {
        String getId();
        String getPostId();
        String getParentId();
    }

    @Query("""
            select c.id as id, c.post.id as postId, c.parent.id as parentId
            from PostComment c
            where c.post.id in :postIds
              and c.hidden = false
              and c.deletedAt is null
            """)
    List<VisibleCommentRef> findVisibleRefsByPostIds(@Param("postIds") Collection<String> postIds);

    default long countReachableVisibleComments(String postId) {
        if (postId == null) {
            return 0L;
        }
        return countReachableVisibleCommentsByPostIds(List.of(postId)).getOrDefault(postId, 0L);
    }

    default Map<String, Long> countReachableVisibleCommentsByPostIds(Collection<String> postIds) {
        if (postIds == null || postIds.isEmpty()) {
            return Map.of();
        }
        Map<String, List<VisibleCommentRef>> refsByPost = new HashMap<>();
        for (VisibleCommentRef ref : findVisibleRefsByPostIds(postIds)) {
            refsByPost.computeIfAbsent(ref.getPostId(), ignored -> new ArrayList<>()).add(ref);
        }
        Map<String, Long> result = new HashMap<>();
        for (String postId : postIds) {
            List<VisibleCommentRef> refs = refsByPost.get(postId);
            if (refs == null || refs.isEmpty()) {
                result.put(postId, 0L);
                continue;
            }
            Map<String, List<String>> childrenByParent = new HashMap<>();
            List<String> roots = new ArrayList<>();
            for (VisibleCommentRef ref : refs) {
                if (ref.getParentId() == null) {
                    roots.add(ref.getId());
                } else {
                    childrenByParent.computeIfAbsent(ref.getParentId(), ignored -> new ArrayList<>()).add(ref.getId());
                }
            }
            Set<String> visited = new HashSet<>(roots);
            Queue<String> queue = new ArrayDeque<>(roots);
            while (!queue.isEmpty()) {
                String current = queue.poll();
                List<String> children = childrenByParent.get(current);
                if (children == null) {
                    continue;
                }
                for (String childId : children) {
                    if (visited.add(childId)) {
                        queue.add(childId);
                    }
                }
            }
            result.put(postId, (long) visited.size());
        }
        return result;
    }
}
