package org.example.edushare.feature.post.dto.response;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class PostModerationStatsResponse {
    private long pending;
    private long approved;
    private long rejected;
    private long hidden;
    private long approvedToday;
    private long rejectedToday;
    private long total;
}
