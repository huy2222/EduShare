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
import org.example.edushare.feature.quiz.entity.QuizQuestionType;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class QuizQuestionRequest {

    @NotNull(message = "Vui lòng chọn loại câu hỏi.")
    private QuizQuestionType questionType;

    @NotBlank(message = "Nội dung câu hỏi không được để trống.")
    @Size(max = 5000, message = "Nội dung câu hỏi tối đa 5000 ký tự.")
    private String content;

    @Size(max = 5000, message = "Giải thích đáp án tối đa 5000 ký tự.")
    private String explanation;

    private String imageUploadId;

    @Size(max = 255, message = "Mô tả ảnh tối đa 255 ký tự.")
    private String imageAlt;

    @Min(value = 1, message = "Điểm mỗi câu tối thiểu là 1.")
    @Max(value = 100, message = "Điểm mỗi câu tối đa là 100.")
    private Integer points;

    @Valid
    private List<QuizOptionRequest> options;
}
