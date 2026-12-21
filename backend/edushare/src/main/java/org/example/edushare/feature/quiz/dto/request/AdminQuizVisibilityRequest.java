package org.example.edushare.feature.quiz.dto.request;

import jakarta.validation.constraints.Size;

public record AdminQuizVisibilityRequest(
        boolean hidden,
        @Size(max = 1000, message = "Lý do không được vượt quá 1000 ký tự.")
        String reason
) {}
