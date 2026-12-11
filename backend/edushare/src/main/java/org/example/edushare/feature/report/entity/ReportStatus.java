package org.example.edushare.feature.report.entity;

import java.util.Set;

public enum ReportStatus {
    PENDING,
    IN_REVIEW,
    RESOLVED,
    DISMISSED;

    public static final Set<ReportStatus> OPEN_STATUSES = Set.of(PENDING, IN_REVIEW);

    public boolean isOpen() {
        return OPEN_STATUSES.contains(this);
    }
}
