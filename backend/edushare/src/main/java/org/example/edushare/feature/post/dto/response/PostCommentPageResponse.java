package org.example.edushare.feature.post.dto.response;

import org.example.edushare.feature.post.entity.PostComment;
import org.springframework.data.domain.Page;
import java.util.List;

public record PostCommentPageResponse(List<PostCommentResponse> items, int page,
        int size, long totalElements, boolean hasNext) {
    public static PostCommentPageResponse from(Page<PostComment> page) {
        return new PostCommentPageResponse(page.getContent().stream()
                .map(PostCommentResponse::from).toList(), page.getNumber(),
                page.getSize(), page.getTotalElements(), page.hasNext());
    }
}
