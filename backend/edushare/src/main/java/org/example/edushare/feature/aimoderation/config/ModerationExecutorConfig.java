package org.example.edushare.feature.aimoderation.config;

import java.util.concurrent.Executor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
public class ModerationExecutorConfig {
    @Bean(name = "moderationExecutor")
    public Executor moderationExecutor(ModerationSettings settings) {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(settings.getMaxConcurrentJobs());
        executor.setMaxPoolSize(settings.getMaxConcurrentJobs());
        executor.setQueueCapacity(0);
        executor.setThreadNamePrefix("ai-moderation-");
        executor.setWaitForTasksToCompleteOnShutdown(false);
        executor.initialize();
        return executor;
    }
}
