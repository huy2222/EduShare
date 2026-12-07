package org.example.edushare.feature.auth.service;

import jakarta.servlet.http.Cookie;
import jakarta.annotation.PostConstruct;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.example.edushare.feature.auth.config.RefreshTokenProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;

@Component
@RequiredArgsConstructor
public class RefreshTokenCookieService {
    private final RefreshTokenProperties properties;

    @PostConstruct
    void validateConfiguration() {
        if ("None".equalsIgnoreCase(properties.getSameSite()) && !properties.isSecure()) {
            throw new IllegalStateException("SameSite=None requires a Secure refresh cookie");
        }
    }

    public void set(HttpServletResponse response, String value) {
        response.addHeader(HttpHeaders.SET_COOKIE, base(value).maxAge(properties.getLifetime()).build().toString());
    }

    public void clear(HttpServletResponse response) {
        response.addHeader(HttpHeaders.SET_COOKIE, base("").maxAge(Duration.ZERO).build().toString());
    }

    public Optional<String> read(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return Optional.empty();
        return Arrays.stream(cookies).filter(cookie -> properties.getCookieName().equals(cookie.getName()))
                .map(Cookie::getValue).filter(StringUtils::hasText).findFirst();
    }

    private ResponseCookie.ResponseCookieBuilder base(String value) {
        var builder = ResponseCookie.from(properties.getCookieName(), value).httpOnly(true)
                .secure(properties.isSecure()).sameSite(properties.getSameSite()).path(properties.getCookiePath());
        if (StringUtils.hasText(properties.getCookieDomain())) builder.domain(properties.getCookieDomain());
        return builder;
    }
}
