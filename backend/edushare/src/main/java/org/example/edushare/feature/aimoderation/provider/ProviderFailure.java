package org.example.edushare.feature.aimoderation.provider;

public class ProviderFailure extends RuntimeException {
    private final boolean retryable;
    public ProviderFailure(boolean retryable, Throwable cause) {
        super(retryable ? "AI provider temporarily unavailable" : "AI provider request failed", cause);
        this.retryable = retryable;
    }
    public boolean retryable() { return retryable; }
}
