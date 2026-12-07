package org.example.edushare.config;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.example.edushare.feature.auth.service.JwtCookieService;
import org.springframework.http.HttpMethod;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class AccessBearerTokenResolver implements BearerTokenResolver {
    private final JwtCookieService jwtCookieService;
    private final DefaultBearerTokenResolver headerResolver = new DefaultBearerTokenResolver();

    @Override
    public String resolve(HttpServletRequest request) {
        // Cookie authentication endpoints remain usable after the access JWT expires.
        if (isCookieAuthEndpoint(request)) return null;
        String header = headerResolver.resolve(request);
        return header != null ? header : jwtCookieService.read(request).orElse(null);
    }

    public String resolveForLogout(HttpServletRequest request) {
        String header = headerResolver.resolve(request);
        return header != null ? header : jwtCookieService.read(request).orElse(null);
    }

    private boolean isCookieAuthEndpoint(HttpServletRequest request) {
        String uri = request.getRequestURI();
        if (HttpMethod.GET.matches(request.getMethod()) && uri.endsWith("/auth/csrf")) return true;
        if (!HttpMethod.POST.matches(request.getMethod())) return false;
        return uri.endsWith("/auth/logout") || uri.endsWith("/auth/refresh")
                || uri.endsWith("/auth/token") || uri.endsWith("/auth/register")
                || uri.endsWith("/auth/verify-email") || uri.endsWith("/auth/resend-otp")
                || uri.endsWith("/auth/forgot-password")
                || uri.endsWith("/auth/verify-password-reset-otp")
                || uri.endsWith("/auth/reset-password")
                || uri.endsWith("/auth/google") || uri.endsWith("/auth/google/link");
    }
}
