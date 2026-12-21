package org.example.edushare.feature.quiz.dto.response;

public record AdminQuizStatsResponse(
        long total,
        long published,
        long hidden,
        long draft
) {}
