package org.example.edushare.feature.auth.service;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.auth.config.RefreshTokenProperties;
import org.example.edushare.feature.auth.dto.response.SessionResponse;
import org.example.edushare.feature.auth.entity.RefreshToken;
import org.example.edushare.feature.auth.repository.RefreshTokenRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.entity.UserStatus;
import org.example.edushare.feature.user.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;

@Service
@RequiredArgsConstructor
public class RefreshTokenService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final RefreshTokenRepository tokens;
    private final UserRepository users;
    private final JwtService jwtService;
    private final RefreshTokenProperties properties;

    @Transactional
    public String issueForAccessToken(String accessToken, HttpServletRequest request) {
        String email = jwtService.subject(accessToken);
        User user = users.findForAuthorization(email)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATED));
        if (user.getStatus() != UserStatus.ACTIVE) throw new AppException(ErrorCode.UNAUTHENTICATED);
        byte[] random = new byte[32];
        RANDOM.nextBytes(random);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(random);
        Instant now = Instant.now();
        RefreshToken token = new RefreshToken();
        token.setUser(user);
        token.setTokenHash(hash(raw));
        String agent = request.getHeader("User-Agent");
        token.setUserAgent(agent);
        token.setDeviceName(StringUtils.hasText(agent) ? agent.substring(0, Math.min(agent.length(), 255)) : "Unknown device");
        String address = request.getRemoteAddr();
        token.setIpAddress(address == null ? null : address.substring(0, Math.min(address.length(), 45)));
        token.setCreatedAt(now);
        token.setExpiresAt(now.plus(properties.getLifetime()));
        tokens.save(token);
        return raw;
    }

    @Transactional
    public String refresh(String raw) {
        RefreshToken token = requireActive(raw);
        token.setLastUsedAt(Instant.now());
        return jwtService.generateToken(token.getUser());
    }

    @Transactional
    public void revokeCurrent(String raw) {
        if (!StringUtils.hasText(raw)) return;
        tokens.findByHashForUpdate(hash(raw)).ifPresent(token -> {
            if (token.getRevokedAt() == null) token.setRevokedAt(Instant.now());
        });
    }

    @Transactional
    public void revokeAllForUser(String userId) {
        tokens.revokeAll(userId, Instant.now());
    }

    @Transactional
    public void revokeAllForEmail(String email) {
        User user = users.findByEmail(email).orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATED));
        revokeAllForUser(user.getId());
    }

    @Transactional(readOnly = true)
    public List<SessionResponse> sessions(String email) {
        return tokens.findActiveByEmail(email, Instant.now()).stream()
                .map(token -> new SessionResponse(token.getId(), token.getDeviceName(), token.getIpAddress(),
                        token.getUserAgent(), token.getCreatedAt(), token.getLastUsedAt(), token.getExpiresAt()))
                .toList();
    }

    @Transactional
    public void revokeSession(String email, Long id) {
        RefreshToken token = tokens.findOwnedForUpdate(id, email)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHORIZED));
        if (token.getRevokedAt() == null) token.setRevokedAt(Instant.now());
    }

    @Transactional
    public int cleanupBatch() {
        Instant cutoff = Instant.now().minus(properties.getRetention());
        List<RefreshToken> batch = tokens.findCleanupBatch(cutoff, PageRequest.of(0, 200));
        tokens.deleteAllInBatch(batch);
        return batch.size();
    }

    private RefreshToken requireActive(String raw) {
        if (!StringUtils.hasText(raw)) throw new AppException(ErrorCode.UNAUTHENTICATED);
        RefreshToken token = tokens.findByHashForUpdate(hash(raw))
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATED));
        if (token.getRevokedAt() != null || !token.getExpiresAt().isAfter(Instant.now())
                || token.getUser().getStatus() != UserStatus.ACTIVE) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return token;
    }

    private String hash(String raw) {
        try {
            byte[] bytes = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(bytes);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
