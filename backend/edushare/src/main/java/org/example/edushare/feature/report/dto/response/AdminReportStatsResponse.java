package org.example.edushare.feature.report.dto.response;

public record AdminReportStatsResponse(
        long pending,
        long inReview,
        long resolved,
        long dismissed,
        long total,
        long documentCount,
        long postCount,
        long commentCount,
        long postCommentCount,
        long quizCount
) {
}
