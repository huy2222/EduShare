package org.example.edushare.feature.aimoderation.service;

import java.util.Collection;
import org.example.edushare.feature.aimoderation.dto.ModerationResult;
import org.example.edushare.feature.aimoderation.entity.ModerationCheck;
import org.example.edushare.feature.aimoderation.entity.ModerationRisk;
import org.springframework.stereotype.Component;

@Component
public class RiskEvaluator {
    public ModerationRisk evaluate(Collection<ModerationResult> results, boolean incomplete) {
        if (results == null || results.isEmpty()) return ModerationRisk.UNKNOWN;
        boolean warning = incomplete;
        boolean pass = false;
        for (ModerationResult result : results) {
            for (ModerationCheck check : result.checks().values()) {
                if (check == ModerationCheck.FAIL) return ModerationRisk.HIGH;
                if (check == ModerationCheck.WARNING || check == ModerationCheck.UNKNOWN) warning = true;
                if (check == ModerationCheck.PASS) pass = true;
            }
        }
        if (warning) return ModerationRisk.MEDIUM;
        return pass ? ModerationRisk.LOW : ModerationRisk.UNKNOWN;
    }
}
