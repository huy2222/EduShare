package org.example.edushare.feature.auth.dto.response;

import java.time.Instant;

public record SessionResponse(Long id, String deviceName, String ipAddress, String userAgent,
                              Instant createdAt, Instant lastUsedAt, Instant expiresAt) {
}
