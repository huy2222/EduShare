package org.example.edushare.feature.auth.service;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.persistence.EntityManager;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.feature.auth.config.RefreshTokenProperties;
import org.example.edushare.feature.auth.entity.Role;
import org.example.edushare.feature.auth.repository.RefreshTokenRepository;
import org.example.edushare.feature.auth.repository.RoleRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.entity.UserStatus;
import org.example.edushare.feature.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;

import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DataJpaTest(properties = {
        "jwt.signerKey=edushare-persistence-test-secret-that-is-at-least-sixty-four-bytes-long!",
        "jwt.valid-duration=900", "jwt.issuer=edushare-test"
})
@Import({RefreshTokenService.class, JwtService.class, RefreshTokenPersistenceTest.Properties.class})
class RefreshTokenPersistenceTest {
    @TestConfiguration
    @EnableConfigurationProperties(RefreshTokenProperties.class)
    static class Properties {}

    @Autowired RefreshTokenService service;
    @Autowired RefreshTokenRepository tokens;
    @Autowired UserRepository users;
    @Autowired RoleRepository roles;
    @Autowired JwtService jwtService;
    @Autowired EntityManager entityManager;

    @Test
    void storesHashedIndependentSessionsAndRevokesOnlyTheSelectedSession() {
        User user = activeUser();
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getHeader("User-Agent")).thenReturn("Test Browser");
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
        String access = jwtService.generateToken(user);

        String first = service.issueForAccessToken(access, request);
        String second = service.issueForAccessToken(access, request);
        assertThat(tokens.findAll()).hasSize(2).allSatisfy(row -> {
            assertThat(row.getTokenHash()).hasSize(64).doesNotContain(first, second);
        });
        assertThat(service.sessions(user.getEmail())).hasSize(2);
        assertThat(service.refresh(first)).isNotEqualTo(access);

        service.revokeCurrent(first);
        assertThatThrownBy(() -> service.refresh(first)).isInstanceOf(AppException.class);
        assertThat(service.refresh(second)).isNotBlank();
        assertThat(service.sessions(user.getEmail())).hasSize(1);
    }

    @Test
    void refusesToRevokeAnotherUsersSession() {
        User user = activeUser();
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
        service.issueForAccessToken(jwtService.generateToken(user), request);
        Long id = tokens.findAll().getFirst().getId();

        assertThatThrownBy(() -> service.revokeSession("other@example.com", id))
                .isInstanceOf(AppException.class);
        assertThat(service.sessions(user.getEmail())).hasSize(1);
    }

    @Test
    void logoutAllRevokesEveryRefreshSessionForTheUser() {
        User user = activeUser();
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
        String access = jwtService.generateToken(user);
        String first = service.issueForAccessToken(access, request);
        String second = service.issueForAccessToken(access, request);

        service.revokeAllForEmail(user.getEmail());
        entityManager.clear();

        assertThat(service.sessions(user.getEmail())).isEmpty();
        assertThatThrownBy(() -> service.refresh(first)).isInstanceOf(AppException.class);
        assertThatThrownBy(() -> service.refresh(second)).isInstanceOf(AppException.class);
    }

    private User activeUser() {
        Role role = roles.saveAndFlush(Role.builder().name("USER").build());
        User user = User.builder().email("student@example.com").password("encoded")
                .status(UserStatus.ACTIVE).roles(new HashSet<>(Set.of(role))).build();
        return users.saveAndFlush(user);
    }
}
