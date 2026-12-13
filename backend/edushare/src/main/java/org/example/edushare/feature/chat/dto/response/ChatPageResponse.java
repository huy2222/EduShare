package org.example.edushare.feature.chat.dto.response;

import org.springframework.data.domain.Page;

import java.util.List;

public record ChatPageResponse<T>(
        List<T> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext
) {
    public static <T> ChatPageResponse<T> from(Page<T> page) {
        return new ChatPageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.hasNext()
        );
    }

    public static <T> ChatPageResponse<T> ofItems(Page<?> page, List<T> items) {
        return new ChatPageResponse<>(
                items,
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.hasNext()
        );
    }
}
