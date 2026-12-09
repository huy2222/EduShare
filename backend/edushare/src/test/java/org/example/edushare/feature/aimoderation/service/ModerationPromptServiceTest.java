package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class ModerationPromptServiceTest {
    @Test
    void keepsQueuedJobsOnTheirOriginalPromptAndUsesDetailedPromptForNewJobs() throws Exception {
        var prompts = new ModerationPromptService(new ObjectMapper());

        assertTrue(ModerationPromptService.supports("v1"));
        assertTrue(ModerationPromptService.supports(ModerationPromptService.VERSION));
        assertFalse(ModerationPromptService.supports("unknown"));
        assertFalse(prompts.system("v1").contains("450–750 từ"));
        assertTrue(prompts.system().contains("450–750 từ"));
        assertTrue(prompts.system().contains("không đọc được"));
        assertThrows(IllegalArgumentException.class, () -> prompts.system("unknown"));
    }
}
