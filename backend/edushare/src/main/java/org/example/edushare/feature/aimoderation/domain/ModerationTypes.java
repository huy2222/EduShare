package org.example.edushare.feature.aimoderation.domain;

public final class ModerationTypes {
    private ModerationTypes() {}

    public enum Target { POST, DOCUMENT }
    public enum Status { PENDING, PROCESSING, COMPLETED, PARTIAL, FAILED, UNSUPPORTED, SKIPPED }
    public enum Risk { LOW, MEDIUM, HIGH, UNKNOWN }
    public enum Check { PASS, WARNING, FAIL, UNKNOWN, NOT_APPLICABLE }
    public enum Severity { LOW, MEDIUM, HIGH }
    public enum Source { POST, DOCUMENT }
}
