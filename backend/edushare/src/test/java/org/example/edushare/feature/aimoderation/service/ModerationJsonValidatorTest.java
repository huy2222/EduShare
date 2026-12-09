package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import java.util.List;
import org.example.edushare.feature.aimoderation.entity.ModerationCheck;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class ModerationJsonValidatorTest {
    private final ModerationJsonValidator validator = new ModerationJsonValidator(new ObjectMapper());
    private static final String CHECKS = """
            {"educationalRelevance":"PASS","spam":"PASS","inappropriateContent":"PASS",
             "titleConsistency":"WARNING","descriptionConsistency":"PASS","subjectConsistency":"PASS",
             "documentTypeConsistency":"PASS","personalInformation":"PASS"}
            """;

    @Test
    void acceptsStructuredOutputAndRedactsContactDetails() {
        String json = """
                {"summary":"Tài liệu Java","checks":%s,"findings":[
                {"category":"TITLE_MISMATCH","severity":"MEDIUM","source":"DOCUMENT",
                "pageNumber":2,"description":"Liên hệ user@example.com","evidence":"Số 0912345678"}],
                "recommendation":"Admin xem trang 2"}
                """.formatted(CHECKS);
        var result = validator.parse(json, 100, 20);
        assertEquals(ModerationCheck.WARNING, result.checks().get("titleConsistency"));
        assertEquals(2, result.findings().getFirst().pageNumber());
        assertEquals("Liên hệ [email đã che]", result.findings().getFirst().description());
        org.junit.jupiter.api.Assertions.assertFalse(result.findings().getFirst().evidence().contains("0912345678"));
    }

    @Test
    void rejectsMissingCheckAndInventedStatus() {
        assertThrows(IllegalArgumentException.class, () -> validator.parse(
                "{\"summary\":\"x\",\"checks\":{},\"findings\":[],\"recommendation\":\"x\"}", null, null));
        assertThrows(IllegalArgumentException.class, () -> validator.parse(
                "{\"summary\":\"x\",\"checks\":" + CHECKS.replace("WARNING", "APPROVED")
                        + ",\"findings\":[],\"recommendation\":\"x\"}", null, null));
    }

    @Test
    void acceptsDetailedSummaryWithoutTruncationAndRejectsOversizedSummary() {
        String summary = "Nội dung tài liệu. ".repeat(300);
        String json = """
                {"summary":"%s","checks":%s,"findings":[],"recommendation":"Cần đối chiếu tài liệu"}
                """.formatted(summary, CHECKS);
        assertEquals(summary, validator.parse(json, null, null).summary());

        String oversized = "x".repeat(12_001);
        String invalid = """
                {"summary":"%s","checks":%s,"findings":[],"recommendation":"Cần đối chiếu tài liệu"}
                """.formatted(oversized, CHECKS);
        assertThrows(IllegalArgumentException.class, () -> validator.parse(invalid, null, null));
    }
}
