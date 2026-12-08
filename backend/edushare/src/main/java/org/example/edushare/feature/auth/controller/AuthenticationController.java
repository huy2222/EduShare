package org.example.edushare.feature.auth.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.auth.dto.request.GoogleLinkRequest;
import org.example.edushare.feature.auth.dto.request.GoogleLoginRequest;
import org.example.edushare.feature.auth.dto.request.ForgotPasswordRequest;
import org.example.edushare.feature.auth.dto.request.LoginRequest;
import org.example.edushare.feature.auth.dto.request.RegisterRequest;
import org.example.edushare.feature.auth.dto.request.ResendOtpRequest;
import org.example.edushare.feature.auth.dto.request.ResetPasswordRequest;
import org.example.edushare.feature.auth.dto.request.VerifyEmailRequest;
import org.example.edushare.feature.auth.dto.response.AuthenticationResponse;
import org.example.edushare.feature.auth.dto.response.CsrfTokenResponse;
import org.example.edushare.feature.auth.dto.response.LoginResponse;
import org.example.edushare.feature.auth.dto.response.RegisterResponse;
import org.example.edushare.feature.auth.dto.response.SessionResponse;
import org.example.edushare.feature.auth.service.AccountLinkService;
import org.example.edushare.feature.auth.service.AuthenticationService;
import org.example.edushare.feature.auth.service.EmailVerificationService;
import org.example.edushare.feature.auth.service.GoogleAuthenticationService;
import org.example.edushare.feature.auth.service.JwtCookieService;
import org.example.edushare.feature.auth.service.JwtService;
import org.example.edushare.feature.auth.service.RefreshTokenCookieService;
import org.example.edushare.feature.auth.service.RefreshTokenService;
import org.example.edushare.feature.auth.service.TokenRevocationService;
import org.example.edushare.config.AccessBearerTokenResolver;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.security.core.Authentication;
import java.util.List;

@RestController
@RequestMapping({"/auth", "/api/auth", "/api/v1/auth"})
@RequiredArgsConstructor
@FieldDefaults(level = lombok.AccessLevel.PRIVATE, makeFinal = true)
public class AuthenticationController {

    AuthenticationService authenticationService;
    EmailVerificationService emailVerificationService;
    GoogleAuthenticationService googleAuthenticationService;
    AccountLinkService accountLinkService;
    JwtCookieService jwtCookieService;
    JwtService jwtService;
    RefreshTokenCookieService refreshTokenCookieService;
    RefreshTokenService refreshTokenService;
    TokenRevocationService tokenRevocationService;
    AccessBearerTokenResolver bearerTokenResolver;


    @PostMapping("/token")
    ApiResponse<LoginResponse> authenticate(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest, HttpServletResponse response) {
        var result = authenticationService.authenticate(request);
        result.setAccessExpiresAt(jwtService.verifyAndRead(result.getToken()).expiresAt());
        refreshTokenCookieService.set(response, refreshTokenService.issueForAccessToken(result.getToken(), servletRequest));
        jwtCookieService.set(response, result.getToken());
        return ApiResponse.<LoginResponse>builder().result(result).build();
    }

    @PostMapping("/register")
    public ApiResponse<RegisterResponse> register(@Valid @RequestBody RegisterRequest request) {
        var result = authenticationService.register(request);
        return ApiResponse.<RegisterResponse>builder()
                .result(result)
                .build();

    }

    @PostMapping("/verify-email")
    public ApiResponse<Void> verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        emailVerificationService.verifyEmail(request);
        return ApiResponse.<Void>builder()
                .message("Email verified successfully")
                .build();
    }

    @PostMapping("/resend-otp")
    public ApiResponse<Void> resendOtp(@Valid @RequestBody ResendOtpRequest request) {
        emailVerificationService.resendOtp(request.getEmail());
        return ApiResponse.<Void>builder()
                .message("A new verification code has been sent")
                .build();
    }

    @PostMapping("/forgot-password")
    public ApiResponse<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        emailVerificationService.requestPasswordReset(request.getEmail());
        return ApiResponse.<Void>builder()
                .message("If the account exists, a password reset code has been sent")
                .build();
    }

    @PostMapping("/verify-password-reset-otp")
    public ApiResponse<Void> verifyPasswordResetOtp(@Valid @RequestBody VerifyEmailRequest request) {
        emailVerificationService.verifyPasswordResetOtp(request);
        return ApiResponse.<Void>builder()
                .message("Password reset code verified successfully")
                .build();
    }

    @PostMapping("/reset-password")
    public ApiResponse<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        emailVerificationService.resetPassword(request);
        return ApiResponse.<Void>builder()
                .message("Password has been reset successfully")
                .build();
    }



    @PostMapping("/google")
    public ApiResponse<AuthenticationResponse> authenticateWithGoogle(
            @Valid @RequestBody GoogleLoginRequest request,
            HttpServletRequest servletRequest, HttpServletResponse response) {
        AuthenticationResponse result = googleAuthenticationService.authenticate(request.idToken());
        if (result.isAccountLinkRequired()) {
            return ApiResponse.<AuthenticationResponse>builder()
                    .code(ErrorCode.ACCOUNT_LINK_REQUIRED.getCode())
                    .message(ErrorCode.ACCOUNT_LINK_REQUIRED.getMessage())
                    .result(result)
                    .build();
        }
        refreshTokenCookieService.set(response, refreshTokenService.issueForAccessToken(result.getToken(), servletRequest));
        jwtCookieService.set(response, result.getToken());
        result.setAccessExpiresAt(jwtService.verifyAndRead(result.getToken()).expiresAt());
        return ApiResponse.<AuthenticationResponse>builder().result(result).build();
    }

    @PostMapping("/google/link")
    public ApiResponse<AuthenticationResponse> linkGoogleAccount(
            @Valid @RequestBody GoogleLinkRequest request,
            HttpServletRequest servletRequest, HttpServletResponse response) {
        AuthenticationResponse result = accountLinkService.linkGoogle(request);
        refreshTokenCookieService.set(response, refreshTokenService.issueForAccessToken(result.getToken(), servletRequest));
        jwtCookieService.set(response, result.getToken());
        result.setAccessExpiresAt(jwtService.verifyAndRead(result.getToken()).expiresAt());
        return ApiResponse.<AuthenticationResponse>builder()
                .result(result)
                .build();
    }

    @GetMapping("/csrf")
    public ApiResponse<CsrfTokenResponse> csrf(CsrfToken csrfToken) {
        return ApiResponse.<CsrfTokenResponse>builder()
                .result(new CsrfTokenResponse(csrfToken.getToken(), csrfToken.getHeaderName()))
                .build();
    }

    @PostMapping("/logout")
    public ApiResponse<Void> logout(HttpServletRequest request, HttpServletResponse response) {
        refreshTokenCookieService.read(request).ifPresent(refreshTokenService::revokeCurrent);
        try {
            String token = bearerTokenResolver.resolveForLogout(request);
            if (StringUtils.hasText(token)) {
                tokenRevocationService.revokeToken(token);
            }
        } catch (AppException | OAuth2AuthenticationException ignored) {
            // Logout is intentionally idempotent for malformed or expired tokens. The
            // cookie is still removed below, but no blacklist entry is created from an
            // unverified token. Persistence failures are not swallowed.
        }
        refreshTokenCookieService.clear(response);
        jwtCookieService.clear(response);
        return ApiResponse.<Void>builder().message("Logged out successfully").build();
    }

    @PostMapping("/refresh")
    public ApiResponse<LoginResponse> refresh(HttpServletRequest request, HttpServletResponse response) {
        String raw = refreshTokenCookieService.read(request)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATED));
        String accessToken = refreshTokenService.refresh(raw);
        jwtCookieService.set(response, accessToken);
        return ApiResponse.<LoginResponse>builder().result(LoginResponse.builder()
                .token(accessToken).authenticated(true)
                .accessExpiresAt(jwtService.verifyAndRead(accessToken).expiresAt()).build()).build();
    }

    @PostMapping("/logout-all")
    public ApiResponse<Void> logoutAll(Authentication authentication, HttpServletResponse response) {
        refreshTokenService.revokeAllForEmail(authentication.getName());
        refreshTokenCookieService.clear(response);
        jwtCookieService.clear(response);
        return ApiResponse.<Void>builder().message("Logged out on all devices").build();
    }

    @GetMapping("/sessions")
    public ApiResponse<List<SessionResponse>> sessions(Authentication authentication) {
        return ApiResponse.<List<SessionResponse>>builder()
                .result(refreshTokenService.sessions(authentication.getName())).build();
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ApiResponse<Void> revokeSession(@PathVariable Long sessionId, Authentication authentication) {
        refreshTokenService.revokeSession(authentication.getName(), sessionId);
        return ApiResponse.<Void>builder().message("Session revoked").build();
    }

}
