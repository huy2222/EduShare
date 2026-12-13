package org.example.edushare.feature.social.dto.response;

import org.springframework.data.domain.Page;

import java.util.List;

public record SocialPageResponse<T>(
        List<T> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext
) {
    public static <T> SocialPageResponse<T> from(Page<T> page) {
        return new SocialPageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.hasNext()
        );
    }
}
