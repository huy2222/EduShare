package org.example.edushare.feature.post.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PostCommentRequest(
        @NotBlank(message = "Hãy nhập nội dung bình luận.")
        @Size(max = 2000, message = "Bình luận tối đa 2.000 ký tự.")
        String content,
        String parentId
) {
}
