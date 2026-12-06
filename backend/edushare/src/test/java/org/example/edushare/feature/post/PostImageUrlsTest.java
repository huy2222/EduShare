package org.example.edushare.feature.post;

import org.example.edushare.feature.post.dto.response.PostFeedItemResponse;
import org.example.edushare.feature.post.dto.response.PostModerationDetailResponse;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionImage;
import org.example.edushare.feature.user.entity.User;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class PostImageUrlsTest {
    @Test
    void feedAndDetailReturnCanonicalUrlsForPreviouslySavedImages() {
        PostVersionImage image = PostVersionImage.builder()
                .id("image-id")
                .imageUrl("/api/v1/posts/images/upload-id/preview")
                .displayOrder(0)
                .build();
        PostVersion version = PostVersion.builder().images(List.of(image)).build();
        Post post = Post.builder()
                .author(User.builder().email("author@example.com").build())
                .latestVersion(version)
                .build();

        assertThat(PostFeedItemResponse.from(post).images().get(0).imageUrl())
                .isEqualTo("/api/posts/images/upload-id/preview");
        assertThat(PostModerationDetailResponse.from(post, List.of()).getImages().get(0).imageUrl())
                .isEqualTo("/api/posts/images/upload-id/preview");
    }

    @Test
    void normalizesDuplicatedVersionsWithoutChangingOtherUrls() {
        assertThat(PostImageUrls.normalize("/edushare/api/v1/v1/posts/images/upload-id/preview"))
                .isEqualTo("/api/posts/images/upload-id/preview");
        assertThat(PostImageUrls.normalize("/api/posts/images/upload-id/preview"))
                .isEqualTo("/api/posts/images/upload-id/preview");
        assertThat(PostImageUrls.normalize("https://example.com/photo.jpg"))
                .isEqualTo("https://example.com/photo.jpg");
    }
}
