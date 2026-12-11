package org.example.edushare.feature.quiz.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.example.edushare.feature.quiz.entity.QuizDifficulty;
import org.example.edushare.feature.quiz.entity.QuizVisibility;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SaveQuizRequest {

    @NotBlank(message = "Tiêu đề bộ quiz không được để trống.")
    @Size(max = 200, message = "Tiêu đề không được vượt quá 200 ký tự.")
    private String title;

    @Size(max = 2000, message = "Mô tả không được vượt quá 2000 ký tự.")
    private String description;

    @NotBlank(message = "Vui lòng chọn môn học cho bộ quiz.")
    private String subjectId;

    private String sourceDocumentId;

    @NotNull(message = "Vui lòng chọn độ khó.")
    private QuizDifficulty difficulty;

    @NotNull(message = "Vui lòng chọn chế độ hiển thị.")
    private QuizVisibility visibility;

    private Boolean publish;

    @Min(value = 60, message = "Thời gian làm bài tối thiểu là 1 phút (60 giây).")
    @Max(value = 10800, message = "Thời gian làm bài tối đa là 180 phút (10800 giây).")
    private Integer timeLimitSeconds;

    private Boolean shuffleQuestions;
    private Boolean shuffleOptions;

    @Valid
    private List<QuizQuestionRequest> questions;

    public boolean isPublish() {
        return Boolean.TRUE.equals(publish);
    }

    public boolean isShuffleQuestions() {
        return Boolean.TRUE.equals(shuffleQuestions);
    }

    public boolean isShuffleOptions() {
        return Boolean.TRUE.equals(shuffleOptions);
    }
}
