package org.example.edushare.feature.aimoderation.service;

import java.util.Collection;
import org.example.edushare.feature.aimoderation.domain.ModerationResult;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Check;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Risk;
import org.springframework.stereotype.Component;

@Component
public class RiskEvaluator {
    public Risk evaluate(Collection<ModerationResult> results, boolean incomplete) {
        if (results == null || results.isEmpty()) return Risk.UNKNOWN;
        boolean warning = incomplete;
        boolean pass = false;
        for (ModerationResult result : results) {
            for (Check check : result.checks().values()) {
                if (check == Check.FAIL) return Risk.HIGH;
                if (check == Check.WARNING || check == Check.UNKNOWN) warning = true;
                if (check == Check.PASS) pass = true;
            }
        }
        if (warning) return Risk.MEDIUM;
        return pass ? Risk.LOW : Risk.UNKNOWN;
    }
}
