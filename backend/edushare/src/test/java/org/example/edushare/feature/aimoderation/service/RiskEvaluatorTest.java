package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.domain.ModerationResult;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Check;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Risk;
import org.junit.jupiter.api.Test;

class RiskEvaluatorTest {
    private final RiskEvaluator evaluator = new RiskEvaluator();
    private ModerationResult result(Check check) {
        return new ModerationResult("summary", Map.of("spam", check), List.of(), "review", null, null);
    }

    @Test void failInOneDocumentDominatesOtherPasses() {
        assertEquals(Risk.HIGH, evaluator.evaluate(List.of(result(Check.PASS), result(Check.FAIL)), true));
    }

    @Test void incompleteOrUnknownRequiresManualAttention() {
        assertEquals(Risk.MEDIUM, evaluator.evaluate(List.of(result(Check.PASS)), true));
        assertEquals(Risk.MEDIUM, evaluator.evaluate(List.of(result(Check.UNKNOWN)), false));
        assertEquals(Risk.UNKNOWN, evaluator.evaluate(List.of(), false));
    }

    @Test void completePassIsLow() {
        assertEquals(Risk.LOW, evaluator.evaluate(List.of(result(Check.PASS)), false));
    }
}
