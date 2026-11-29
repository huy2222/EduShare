package org.example.edushare.feature.post.dto.response;

import lombok.Builder;
import lombok.Data;
import org.springframework.data.domain.Page;

import java.util.List;

@Data
@Builder
public class PostModerationPageResponse {
    private List<PostModerationListItemResponse> items;
    private int page;
    private int size;
    private long totalElements;
    private int totalPages;

    public static PostModerationPageResponse from(Page<org.example.edushare.feature.post.entity.Post> page) {
        return builder()
                .items(page.getContent().stream().map(PostModerationListItemResponse::from).toList())
                .page(page.getNumber())
                .size(page.getSize())
                .totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages())
                .build();
    }
}
