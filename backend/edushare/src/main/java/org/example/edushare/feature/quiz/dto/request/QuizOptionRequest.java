package org.example.edushare.feature.quiz.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class QuizOptionRequest {

    @NotBlank(message = "Nội dung đáp án không được để trống.")
    @Size(max = 1000, message = "Nội dung đáp án tối đa 1000 ký tự.")
    private String content;

    private Boolean correct;

    public boolean isCorrect() {
        return Boolean.TRUE.equals(correct);
    }
}
