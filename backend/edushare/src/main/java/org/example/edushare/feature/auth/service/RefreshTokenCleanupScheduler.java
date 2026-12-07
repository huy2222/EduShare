package org.example.edushare.feature.auth.service;

import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class RefreshTokenCleanupScheduler {
    private final RefreshTokenService refreshTokenService;

    @Scheduled(cron = "${app.security.refresh-token.cleanup-cron:0 15 3 * * *}", zone = "UTC")
    public int cleanup() {
        int deleted = 0;
        // Each service call commits a separate small transaction.
        for (int batch = 0; batch < 100; batch++) {
            int count = refreshTokenService.cleanupBatch();
            deleted += count;
            if (count < 200) break;
        }
        return deleted;
    }
}
