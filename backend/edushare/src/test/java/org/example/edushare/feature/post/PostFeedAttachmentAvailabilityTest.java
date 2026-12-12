package org.example.edushare.feature.post;

import java.util.List;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.post.dto.response.PostFeedItemResponse;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionDocument;
import org.example.edushare.feature.user.entity.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import static org.assertj.core.api.Assertions.assertThat;

class PostFeedAttachmentAvailabilityTest {
    private Document publishedDocument() {
        var version = DocumentVersion.builder().id("document-version")
                .title("Tài liệu học tập").status(DocumentVersionStatus.APPROVED)
                .scanStatus(ScanStatus.CLEAN).build();
        return Document.builder().id("document").status(DocumentStatus.PUBLISHED)
                .latestVersion(version).publishedVersion(version).build();
    }

    private Post postWith(Document document) {
        var version = PostVersion.builder().content("Nội dung bài viết vẫn hiển thị")
                .documents(List.of(PostVersionDocument.builder().document(document).displayOrder(0).build()))
                .build();
        return Post.builder().id("post").author(User.builder().id("author").build())
                .status(PostStatus.PUBLISHED).publishedVersion(version).build();
    }

    @ParameterizedTest
    @EnumSource(value = DocumentStatus.class, names = {"HIDDEN", "DELETED", "UNPUBLISHED", "ARCHIVED"})
    void unavailableDocumentKeepsItsPlaceWithoutHidingThePost(DocumentStatus status) {
        var document = publishedDocument();
        document.setStatus(status);
        var post = postWith(document);

        var response = PostFeedItemResponse.from(post);

        assertThat(response.content()).isEqualTo("Nội dung bài viết vẫn hiển thị");
        assertThat(response.documents()).hasSize(1);
        assertThat(response.documents().get(0).id()).isEqualTo("document");
        assertThat(response.documents().get(0).available()).isFalse();
        assertThat(post.getStatus()).isEqualTo(PostStatus.PUBLISHED);
    }

    @Test
    void restoredDocumentIsAvailableAgainAndUsesThePublishedVersionForEligibility() {
        var document = publishedDocument();
        var post = postWith(document);
        document.setStatus(DocumentStatus.HIDDEN);
        assertThat(PostFeedItemResponse.from(post).documents().get(0).available()).isFalse();

        document.setStatus(DocumentStatus.PUBLISHED);
        document.setLatestVersion(DocumentVersion.builder().status(DocumentVersionStatus.PENDING).build());
        assertThat(PostFeedItemResponse.from(post).documents().get(0).available()).isTrue();
    }

    @Test
    void documentsRequireACleanApprovedPublishedVersion() {
        var document = publishedDocument();
        var post = postWith(document);
        assertThat(PostFeedItemResponse.from(post).documents().get(0).available()).isTrue();

        document.getPublishedVersion().setScanStatus(ScanStatus.INFECTED);
        assertThat(PostFeedItemResponse.from(post).documents().get(0).available()).isFalse();
        document.getPublishedVersion().setScanStatus(ScanStatus.CLEAN);
        document.getPublishedVersion().setStatus(DocumentVersionStatus.REJECTED);
        assertThat(PostFeedItemResponse.from(post).documents().get(0).available()).isFalse();
        document.setPublishedVersion(null);
        assertThat(PostFeedItemResponse.from(post).documents().get(0).available()).isFalse();
    }
}
