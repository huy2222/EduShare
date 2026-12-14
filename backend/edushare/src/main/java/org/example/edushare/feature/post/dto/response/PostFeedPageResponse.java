package org.example.edushare.feature.post.dto.response;

import lombok.Builder;
import lombok.Data;
import org.springframework.data.domain.Page;

import java.util.List;

@Data
@Builder
public class PostFeedPageResponse {
    private List<PostFeedItemResponse> items;
    private int page;
    private int size;
    private long totalElements;
    private int totalPages;
    private boolean hasNext;

    public static PostFeedPageResponse from(Page<org.example.edushare.feature.post.entity.Post> page) {
        return builder()
                .items(page.getContent().stream().map(PostFeedItemResponse::from).toList())
                .page(page.getNumber())
                .size(page.getSize())
                .totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages())
                .hasNext(page.hasNext())
                .build();
    }

    public static PostFeedPageResponse ofItems(Page<?> page, List<PostFeedItemResponse> items) {
        return builder()
                .items(items)
                .page(page.getNumber())
                .size(page.getSize())
                .totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages())
                .hasNext(page.hasNext())
                .build();
    }
}
