package org.example.edushare.feature.quiz.dto.response;

import org.example.edushare.feature.quiz.entity.QuizQuestionType;

import java.util.List;

public record QuizImportPreviewResponse(
        String suggestedTitle,
        String suggestedDescription,
        int totalDetected,
        int importedCount,
        int skippedCount,
        List<ImportedQuestion> questions,
        List<ImportWarning> warnings
) {

    public record ImportedQuestion(
            QuizQuestionType questionType,
            String content,
            String explanation,
            int points,
            List<ImportedOption> options
    ) {}

    public record ImportedOption(
            String content,
            boolean correct
    ) {}

    public record ImportWarning(
            String questionLabel,
            String message
    ) {}
}
