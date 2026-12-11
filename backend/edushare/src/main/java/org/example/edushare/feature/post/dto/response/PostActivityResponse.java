package org.example.edushare.feature.post.dto.response;

import java.time.LocalDateTime;

public record PostActivityResponse(String id, String group, String action, String actorName,
        LocalDateTime createdAt, String reason, String targetKey,
        String previousStatus, String newStatus, String aiReportId) {}
