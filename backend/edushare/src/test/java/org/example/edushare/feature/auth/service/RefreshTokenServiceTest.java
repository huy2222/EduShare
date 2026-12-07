package org.example.edushare.feature.auth.service;

import jakarta.servlet.http.HttpServletRequest;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.feature.auth.config.RefreshTokenProperties;
import org.example.edushare.feature.auth.entity.RefreshToken;
import org.example.edushare.feature.auth.repository.RefreshTokenRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.entity.UserStatus;
import org.example.edushare.feature.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;

import java.time.Instant;
import java.util.Optional;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {
    @Mock RefreshTokenRepository tokens;
    @Mock UserRepository users;
    @Mock JwtService jwtService;
    @Mock HttpServletRequest request;
    RefreshTokenService service;
    User user;

    @BeforeEach
    void setUp() {
        service = new RefreshTokenService(tokens, users, jwtService, new RefreshTokenProperties());
        user = new User();
        user.setId("user-1");
        user.setEmail("student@example.com");
        user.setStatus(UserStatus.ACTIVE);
    }

    @Test
    void issueStoresOnlyHashAndCreatesIndependentSessions() {
        when(jwtService.subject("access")).thenReturn(user.getEmail());
        when(users.findForAuthorization(user.getEmail())).thenReturn(Optional.of(user));
        when(request.getHeader("User-Agent")).thenReturn("Browser A");
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");

        String first = service.issueForAccessToken("access", request);
        String second = service.issueForAccessToken("access", request);

        ArgumentCaptor<RefreshToken> saved = ArgumentCaptor.forClass(RefreshToken.class);
        verify(tokens, times(2)).save(saved.capture());
        assertThat(first).isNotEqualTo(second).hasSizeGreaterThanOrEqualTo(43);
        assertThat(saved.getAllValues()).allSatisfy(row -> {
            assertThat(row.getTokenHash()).hasSize(64).doesNotContain(first, second);
            assertThat(row.getUser()).isSameAs(user);
            assertThat(row.getExpiresAt()).isAfter(row.getCreatedAt());
        });
        assertThat(saved.getAllValues().get(0).getTokenHash())
                .isNotEqualTo(saved.getAllValues().get(1).getTokenHash());
    }

    @Test
    void refreshReusesSessionAndUpdatesActivity() {
        RefreshToken row = activeToken();
        when(tokens.findByHashForUpdate(any())).thenReturn(Optional.of(row));
        when(jwtService.generateToken(user)).thenReturn("new-access");

        assertThat(service.refresh("opaque")).isEqualTo("new-access");
        assertThat(row.getLastUsedAt()).isNotNull();
        verify(tokens, never()).save(any());
    }

    @Test
    void refreshRejectsMissingExpiredRevokedAndDisabledSessions() {
        assertThatThrownBy(() -> service.refresh(""))
                .isInstanceOf(AppException.class);
        when(tokens.findByHashForUpdate(any())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.refresh("changed"))
                .isInstanceOf(AppException.class);

        RefreshToken row = activeToken();
        when(tokens.findByHashForUpdate(any())).thenReturn(Optional.of(row));
        row.setExpiresAt(Instant.now().minusSeconds(1));
        assertThatThrownBy(() -> service.refresh("opaque")).isInstanceOf(AppException.class);
        row.setExpiresAt(Instant.now().plusSeconds(60));
        row.setRevokedAt(Instant.now());
        assertThatThrownBy(() -> service.refresh("opaque")).isInstanceOf(AppException.class);
        row.setRevokedAt(null);
        user.setStatus(UserStatus.BANNED);
        assertThatThrownBy(() -> service.refresh("opaque")).isInstanceOf(AppException.class);
    }

    @Test
    void revokeCurrentDoesNotTouchOtherSessions() {
        RefreshToken row = activeToken();
        when(tokens.findByHashForUpdate(any())).thenReturn(Optional.of(row));
        service.revokeCurrent("opaque");
        assertThat(row.getRevokedAt()).isNotNull();
        verify(tokens, times(1)).findByHashForUpdate(any());
    }

    @Test
    void cleanupDeletesOnlyTheSelectedRetentionBatch() {
        RefreshToken row = activeToken();
        when(tokens.findCleanupBatch(any(), any(Pageable.class))).thenReturn(List.of(row));

        assertThat(service.cleanupBatch()).isEqualTo(1);
        verify(tokens).deleteAllInBatch(List.of(row));
    }

    private RefreshToken activeToken() {
        RefreshToken row = new RefreshToken();
        row.setUser(user);
        row.setExpiresAt(Instant.now().plusSeconds(60));
        return row;
    }
}
