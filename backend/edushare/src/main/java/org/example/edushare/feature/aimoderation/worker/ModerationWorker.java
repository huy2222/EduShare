package org.example.edushare.feature.aimoderation.worker;

import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicInteger;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.service.ModerationJobStore;
import org.example.edushare.feature.aimoderation.service.ModerationProcessingService;
import org.example.edushare.feature.aimoderation.service.ModerationQueueService;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ModerationWorker {
    private final ModerationSettings settings;
    private final ModerationQueueService queue;
    private final ModerationJobStore store;
    private final ModerationProcessingService processor;
    private final Executor executor;
    private final AtomicInteger active = new AtomicInteger();

    public ModerationWorker(ModerationSettings settings, ModerationQueueService queue,
                            ModerationJobStore store, ModerationProcessingService processor,
                            @Qualifier("moderationExecutor") Executor executor) {
        this.settings = settings; this.queue = queue; this.store = store;
        this.processor = processor; this.executor = executor;
    }

    @Scheduled(fixedDelayString = "${ai.moderation.poll-delay-milliseconds:5000}")
    public void poll() {
        if (!settings.isEnabled()) return;
        queue.discover();
        store.requeueStale();
        for (String id : store.ready(settings.getMaxConcurrentJobs())) {
            if (active.get() >= settings.getMaxConcurrentJobs()) break;
            active.incrementAndGet();
            int attempt = store.claim(id);
            if (attempt == 0) { active.decrementAndGet(); continue; }
            try {
                executor.execute(() -> {
                    try { processor.process(id, attempt); }
                    finally { active.decrementAndGet(); }
                });
            } catch (RejectedExecutionException rejected) {
                active.decrementAndGet();
                store.fail(id, attempt, true, 0);
            }
        }
    }
}
