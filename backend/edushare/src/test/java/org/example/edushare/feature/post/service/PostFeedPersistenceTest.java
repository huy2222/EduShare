package org.example.edushare.feature.post.service;

import jakarta.persistence.EntityManager;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.data.domain.PageRequest;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
class PostFeedPersistenceTest {
    @Autowired PostRepository posts;
    @Autowired PostVersionRepository versions;
    @Autowired UserRepository users;
    @Autowired EntityManager entityManager;

    @Test
    void publicFeedExcludesPrivatePendingAndHiddenPosts() {
        User author = users.save(User.builder().email("feed-author@example.com").build());
        Post visible = post(author, PostStatus.PUBLISHED, PostVisibility.PUBLIC, PostVersionStatus.APPROVED);
        post(author, PostStatus.PUBLISHED, PostVisibility.PRIVATE, PostVersionStatus.APPROVED);
        post(author, PostStatus.PUBLISHED, PostVisibility.PUBLIC, PostVersionStatus.PENDING);
        post(author, PostStatus.HIDDEN, PostVisibility.PUBLIC, PostVersionStatus.APPROVED);
        entityManager.flush();
        entityManager.clear();

        var page = posts.findPublishedFeed(PostStatus.PUBLISHED, PostVersionStatus.APPROVED,
                PostVisibility.PUBLIC, PageRequest.of(0, 10));

        assertThat(page.getTotalElements()).isEqualTo(1);
        assertThat(page.getContent()).extracting(Post::getId).containsExactly(visible.getId());
    }

    private Post post(User author, PostStatus status, PostVisibility visibility, PostVersionStatus versionStatus) {
        Post post = posts.saveAndFlush(Post.builder().author(author).status(status).visibility(visibility).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder()
                .post(post).versionNumber(1).content("Bài viết thử nghiệm").status(versionStatus).build());
        post.setLatestVersion(version);
        post.setPublishedVersion(version);
        return posts.saveAndFlush(post);
    }
}
