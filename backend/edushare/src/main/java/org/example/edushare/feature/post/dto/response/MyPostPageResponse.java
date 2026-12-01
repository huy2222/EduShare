package org.example.edushare.feature.post.dto.response;

import lombok.Builder;
import lombok.Value;
import org.example.edushare.feature.post.entity.Post;
import org.springframework.data.domain.Page;

import java.util.List;

@Value
@Builder
public class MyPostPageResponse {
    List<MyPostListItemResponse> items;
    int page;
    int size;
    long totalElements;
    int totalPages;
    boolean hasNext;

    public static MyPostPageResponse from(Page<Post> page) {
        return builder()
                .items(page.getContent().stream().map(MyPostListItemResponse::from).toList())
                .page(page.getNumber())
                .size(page.getSize())
                .totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages())
                .hasNext(page.hasNext())
                .build();
    }
}
