package org.example.edushare.feature.auth.controller;

import org.example.edushare.config.CustomJwtDecoder;
import org.example.edushare.feature.auth.dto.response.AuthenticationResponse;
import org.example.edushare.feature.auth.dto.response.LoginResponse;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.auth.service.AccountLinkService;
import org.example.edushare.feature.auth.service.AuthenticationService;
import org.example.edushare.feature.auth.service.EmailVerificationService;
import org.example.edushare.feature.auth.service.GoogleAuthenticationService;
import org.example.edushare.feature.auth.service.JwtService;
import org.example.edushare.feature.auth.service.RefreshTokenService;
import org.example.edushare.feature.auth.service.TokenRevocationService;
import org.example.edushare.feature.user.dto.response.UserResponse;
import org.example.edushare.feature.user.service.UserService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.time.Instant;
import java.time.Duration;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = {
        "app.security.cookie.secure=true",
        "app.security.cookie.same-site=Lax",
        "app.security.cookie.path=/",
        "app.security.refresh-token.secure=true",
        "app.security.cors.allowed-origins[0]=http://localhost:5173"
})
class AuthenticationCookieSecurityTest {
    private MockMvc mockMvc;
    @Autowired
    private WebApplicationContext applicationContext;

    @MockitoBean
    private AuthenticationService authenticationService;
    @MockitoBean
    private EmailVerificationService emailVerificationService;
    @MockitoBean
    private GoogleAuthenticationService googleAuthenticationService;
    @MockitoBean
    private AccountLinkService accountLinkService;
    @MockitoBean
    private TokenRevocationService tokenRevocationService;
    @MockitoBean
    private JwtService jwtService;
    @MockitoBean
    private RefreshTokenService refreshTokenService;
    @MockitoBean
    private CustomJwtDecoder customJwtDecoder;
    @MockitoBean
    private UserService userService;

    @BeforeEach
    void setUpMockMvc() {
        mockMvc = webAppContextSetup(applicationContext).apply(springSecurity()).build();
    }

    @Test
    void passwordLoginReturnsSeparateHttpOnlyCookiesWithoutJwtInBody() throws Exception {
        when(authenticationService.authenticate(org.mockito.ArgumentMatchers.any()))
                .thenReturn(LoginResponse.builder().token("signed.jwt.value").authenticated(true).build());
        when(refreshTokenService.issueForAccessToken("signed.jwt.value")).thenReturn("opaque-refresh");
        when(jwtService.remainingValidity("signed.jwt.value")).thenReturn(Duration.ofSeconds(900));
        when(jwtService.verifyAndRead("signed.jwt.value")).thenReturn(
                new JwtService.VerifiedToken("token-id", Instant.now().plusSeconds(900)));

        mockMvc.perform(post("/api/v1/auth/token")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"student@example.com\",\"password\":\"Password123\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Set-Cookie", containsString("refresh_token=opaque-refresh")))
                .andExpect(header().string("Set-Cookie", containsString("Max-Age=604800")))
                .andExpect(header().string("Set-Cookie", containsString("Secure")))
                .andExpect(header().string("Set-Cookie", containsString("HttpOnly")))
                .andExpect(header().string("Set-Cookie", containsString("SameSite=Lax")))
                .andExpect(jsonPath("$.result.authenticated").value(true))
                .andExpect(jsonPath("$.result.accessExpiresAt").exists())
                .andExpect(jsonPath("$.result.token").doesNotExist())
                .andExpect(result -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                        .anySatisfy(cookie -> assertThat(cookie).contains("access_token=signed.jwt.value", "Max-Age=900", "Secure", "HttpOnly", "SameSite=Lax")));
    }

    @Test
    void googleLoginSetsCookieButLinkConfirmationDoesNotIssueJwtEarly() throws Exception {
        when(googleAuthenticationService.authenticate("google-token"))
                .thenReturn(AuthenticationResponse.authenticated("google-jwt"));
        when(refreshTokenService.issueForAccessToken("google-jwt")).thenReturn("google-refresh");
        when(jwtService.remainingValidity("google-jwt")).thenReturn(Duration.ofSeconds(900));
        when(jwtService.verifyAndRead("google-jwt")).thenReturn(
                new JwtService.VerifiedToken("token-id", Instant.now().plusSeconds(900)));

        mockMvc.perform(post("/api/v1/auth/google")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"google-token\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Set-Cookie", containsString("refresh_token=google-refresh")))
                .andExpect(jsonPath("$.result.token").doesNotExist())
                .andExpect(jsonPath("$.result.accessExpiresAt").exists())
                .andExpect(result -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                        .anySatisfy(cookie -> assertThat(cookie).contains("access_token=google-jwt", "HttpOnly")));

        when(googleAuthenticationService.authenticate("needs-link"))
                .thenReturn(AuthenticationResponse.linkRequired("short-link-token"));

        mockMvc.perform(post("/api/v1/auth/google")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"needs-link\"}"))
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(jsonPath("$.result.linkToken").value("short-link-token"));
    }

    @Test
    void logoutRequiresCsrfRevokesTokenAndExpiresCookie() throws Exception {
        mockMvc.perform(post("/api/v1/auth/logout")
                        .cookie(new jakarta.servlet.http.Cookie("refresh_token", "refresh-to-revoke")))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/auth/logout")
                        .with(csrf())
                        .cookie(new jakarta.servlet.http.Cookie("refresh_token", "refresh-to-revoke"))
                        .cookie(new jakarta.servlet.http.Cookie("access_token", "jwt-to-revoke")))
                .andExpect(status().isOk())
                .andExpect(result -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                        .anySatisfy(cookie -> assertThat(cookie).contains("refresh_token=", "Max-Age=0")))
                .andExpect(result -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                        .anySatisfy(cookie -> assertThat(cookie).contains("access_token=", "Max-Age=0")));

        verify(tokenRevocationService).revokeToken("jwt-to-revoke");
        verify(refreshTokenService).revokeCurrent("refresh-to-revoke");
    }

    @Test
    void changePasswordRequiresAuthAndCsrfThenRevokesAccessTokenAndClearsCookies() throws Exception {
        mockMvc.perform(post("/api/v1/auth/change-password")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"OldPass1!\",\"newPassword\":\"NewPass2@\"}"))
                .andExpect(status().isUnauthorized());

        when(customJwtDecoder.decode("active-jwt")).thenReturn(jwt("active-jwt"));

        mockMvc.perform(post("/api/v1/auth/change-password")
                        .cookie(new jakarta.servlet.http.Cookie("access_token", "active-jwt"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"OldPass1!\",\"newPassword\":\"NewPass2@\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/auth/change-password")
                        .with(csrf())
                        .cookie(new jakarta.servlet.http.Cookie("refresh_token", "refresh-cookie"))
                        .cookie(new jakarta.servlet.http.Cookie("access_token", "active-jwt"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"OldPass1!\",\"newPassword\":\"NewPass2@\"}"))
                .andExpect(status().isOk())
                .andExpect(result -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                        .anySatisfy(cookie -> assertThat(cookie).contains("refresh_token=", "Max-Age=0")))
                .andExpect(result -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                        .anySatisfy(cookie -> assertThat(cookie).contains("access_token=", "Max-Age=0")));

        verify(authenticationService).changePassword(org.mockito.ArgumentMatchers.any());
        verify(tokenRevocationService).revokeToken("active-jwt");
    }

    @Test
    void accessCookieAuthenticatesProtectedEndpoint() throws Exception {
        when(customJwtDecoder.decode("header-jwt")).thenReturn(jwt("header-jwt"));
        when(userService.getMyInfo()).thenReturn(UserResponse.builder()
                .id("user-1").email("student@example.com").build());

        mockMvc.perform(get("/api/v1/users/me")
                        .cookie(new jakarta.servlet.http.Cookie("refresh_token", "opaque-refresh"))
                        .cookie(new jakarta.servlet.http.Cookie("access_token", "header-jwt")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.email").value("student@example.com"));
    }

    @Test
    void missingExpiredOrBadSignatureTokenGetsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/v1/users/me"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/users/me")
                        .cookie(new jakarta.servlet.http.Cookie("refresh_token", "opaque-refresh")))
                .andExpect(status().isUnauthorized());

        when(customJwtDecoder.decode("expired-jwt")).thenThrow(new BadJwtException("expired"));
        mockMvc.perform(get("/api/v1/users/me")
                        .cookie(new jakarta.servlet.http.Cookie("access_token", "expired-jwt")))
                .andExpect(status().isUnauthorized());

        when(customJwtDecoder.decode("bad-signature")).thenThrow(new BadJwtException("bad signature"));
        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer bad-signature"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void refreshRequiresCookieAndCsrfAndReturnsOnlyNewAccessToken() throws Exception {
        mockMvc.perform(post("/api/v1/auth/refresh").with(csrf()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .cookie(new jakarta.servlet.http.Cookie("refresh_token", "opaque-refresh")))
                .andExpect(status().isForbidden());

        when(refreshTokenService.refresh("opaque-refresh")).thenReturn("new-access");
        when(jwtService.remainingValidity("new-access")).thenReturn(Duration.ofSeconds(900));
        when(jwtService.verifyAndRead("new-access")).thenReturn(
                new JwtService.VerifiedToken("token-id", Instant.now().plusSeconds(900)));
        mockMvc.perform(post("/api/v1/auth/refresh").with(csrf())
                        .cookie(new jakarta.servlet.http.Cookie("refresh_token", "opaque-refresh"))
                        .header("Authorization", "Bearer expired-access"))
                .andExpect(status().isOk())
                .andExpect(result -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                        .anySatisfy(cookie -> assertThat(cookie).contains("access_token=new-access", "HttpOnly")))
                .andExpect(jsonPath("$.result.accessExpiresAt").exists())
                .andExpect(jsonPath("$.result.token").doesNotExist());

        when(refreshTokenService.refresh("opaque-refresh"))
                .thenThrow(new AppException(ErrorCode.UNAUTHENTICATED));
        mockMvc.perform(post("/api/v1/auth/refresh").with(csrf())
                        .cookie(new jakarta.servlet.http.Cookie("refresh_token", "opaque-refresh")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void sessionManagementEndpointsAreNoLongerAvailable() {
        var mappings = applicationContext.getBean("requestMappingHandlerMapping", RequestMappingHandlerMapping.class)
                .getHandlerMethods().keySet();
        for (String prefix : new String[]{"/auth", "/api/auth", "/api/v1/auth"}) {
            assertThat(mappings).flatExtracting(mapping -> mapping.getPatternValues())
                    .doesNotContain(prefix + "/sessions", prefix + "/sessions/{sessionId}", prefix + "/logout-all");
        }
    }

    @Test
    void expiredAccessHeaderDoesNotBlockPublicRegistration() throws Exception {
        mockMvc.perform(post("/api/v1/auth/register").with(csrf())
                        .header("Authorization", "Bearer expired-access")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Student\",\"email\":\"student@example.com\",\"password\":\"Password123\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void csrfBootstrapIsPublicAndCorsAllowsConfiguredCredentialedOrigin() throws Exception {
        mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.token").isNotEmpty())
                .andExpect(jsonPath("$.result.headerName").isNotEmpty());

        mockMvc.perform(options("/api/v1/users/me")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
    }

    private Jwt jwt(String value) {
        Instant now = Instant.now();
        return new Jwt(value, now, now.plusSeconds(3600),
                Map.of("alg", "HS512"),
                Map.of("sub", "student@example.com", "scope", "ROLE_USER"));
    }
}
