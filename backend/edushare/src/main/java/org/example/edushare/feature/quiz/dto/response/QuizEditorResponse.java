package org.example.edushare.feature.quiz.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.quiz.QuizImageUrls;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizDifficulty;
import org.example.edushare.feature.quiz.entity.QuizOption;
import org.example.edushare.feature.quiz.entity.QuizQuestion;
import org.example.edushare.feature.quiz.entity.QuizQuestionType;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;

import java.util.List;

@Data
@Builder
public class QuizEditorResponse {
    private String id;
    private String title;
    private String description;
    private String subjectId;
    private String facultyId;
    private String sourceDocumentId;
    private QuizDifficulty difficulty;
    private QuizVisibility visibility;
    private QuizStatus status;
    private Integer timeLimitSeconds;
    private boolean shuffleQuestions;
    private boolean shuffleOptions;
    private List<QuestionItem> questions;

    @Data
    @Builder
    public static class QuestionItem {
        private String id;
        private int orderIndex;
        private QuizQuestionType questionType;
        private String content;
        private String explanation;
        private String imageUploadId;
        private String imageUrl;
        private String imageAlt;
        private int points;
        private List<OptionItem> options;

        public static QuestionItem from(QuizQuestion question, List<QuizOption> options) {
            String uploadId = question.getImageUpload() != null ? question.getImageUpload().getId() : null;
            return QuestionItem.builder()
                    .id(question.getId())
                    .orderIndex(question.getOrderIndex())
                    .questionType(question.getQuestionType())
                    .content(question.getContent())
                    .explanation(question.getExplanation())
                    .imageUploadId(uploadId)
                    .imageUrl(QuizImageUrls.forUpload(uploadId))
                    .imageAlt(question.getImageAlt())
                    .points(question.getPoints())
                    .options(options.stream().map(OptionItem::from).toList())
                    .build();
        }
    }

    @Data
    @Builder
    public static class OptionItem {
        private String id;
        private int orderIndex;
        private String content;
        private boolean correct;

        public static OptionItem from(QuizOption option) {
            return OptionItem.builder()
                    .id(option.getId())
                    .orderIndex(option.getOrderIndex())
                    .content(option.getContent())
                    .correct(option.isCorrect())
                    .build();
        }
    }

    public static QuizEditorResponse from(Quiz quiz, List<QuestionItem> questions) {
        return QuizEditorResponse.builder()
                .id(quiz.getId())
                .title(quiz.getTitle())
                .description(quiz.getDescription())
                .subjectId(quiz.getSubject().getId())
                .facultyId(quiz.getSubject().getFaculty() != null ? quiz.getSubject().getFaculty().getId() : null)
                .sourceDocumentId(quiz.getSourceDocument() != null ? quiz.getSourceDocument().getId() : null)
                .difficulty(quiz.getDifficulty())
                .visibility(quiz.getVisibility())
                .status(quiz.getStatus())
                .timeLimitSeconds(quiz.getTimeLimitSeconds())
                .shuffleQuestions(quiz.isShuffleQuestions())
                .shuffleOptions(quiz.isShuffleOptions())
                .questions(questions)
                .build();
    }
}
