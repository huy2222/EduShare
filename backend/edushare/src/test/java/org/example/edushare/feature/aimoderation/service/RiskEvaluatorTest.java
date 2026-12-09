package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.dto.ModerationResult;
import org.example.edushare.feature.aimoderation.entity.ModerationCheck;
import org.example.edushare.feature.aimoderation.entity.ModerationRisk;
import org.junit.jupiter.api.Test;

class RiskEvaluatorTest {
    private final RiskEvaluator evaluator = new RiskEvaluator();
    private ModerationResult result(ModerationCheck check) {
        return new ModerationResult("summary", Map.of("spam", check), List.of(), "review", null, null);
    }

    @Test void failInOneDocumentDominatesOtherPasses() {
        assertEquals(ModerationRisk.HIGH, evaluator.evaluate(List.of(result(ModerationCheck.PASS), result(ModerationCheck.FAIL)), true));
    }

    @Test void incompleteOrUnknownRequiresManualAttention() {
        assertEquals(ModerationRisk.MEDIUM, evaluator.evaluate(List.of(result(ModerationCheck.PASS)), true));
        assertEquals(ModerationRisk.MEDIUM, evaluator.evaluate(List.of(result(ModerationCheck.UNKNOWN)), false));
        assertEquals(ModerationRisk.UNKNOWN, evaluator.evaluate(List.of(), false));
    }

    @Test void completePassIsLow() {
        assertEquals(ModerationRisk.LOW, evaluator.evaluate(List.of(result(ModerationCheck.PASS)), false));
    }
}
