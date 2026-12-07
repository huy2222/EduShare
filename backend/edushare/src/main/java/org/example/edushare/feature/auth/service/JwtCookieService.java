package org.example.edushare.feature.auth.service;

import jakarta.annotation.PostConstruct;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.example.edushare.feature.auth.config.AuthCookieProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;

@Component
@RequiredArgsConstructor
public class JwtCookieService {
    private final AuthCookieProperties properties;
    private final JwtService jwtService;

    @PostConstruct
    void validateConfiguration() {
        if ("None".equalsIgnoreCase(properties.getSameSite()) && !properties.isSecure()) {
            throw new IllegalStateException("SameSite=None requires a Secure access cookie");
        }
    }

    public void set(HttpServletResponse response, String jwt) {
        response.addHeader(HttpHeaders.SET_COOKIE,
                base(jwt).maxAge(jwtService.remainingValidity(jwt)).build().toString());
    }

    public void clear(HttpServletResponse response) {
        response.addHeader(HttpHeaders.SET_COOKIE,
                base("").maxAge(Duration.ZERO).build().toString());
    }

    public Optional<String> read(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return Optional.empty();
        return Arrays.stream(cookies).filter(cookie -> properties.getName().equals(cookie.getName()))
                .map(Cookie::getValue).filter(StringUtils::hasText).findFirst();
    }

    private ResponseCookie.ResponseCookieBuilder base(String value) {
        return ResponseCookie.from(properties.getName(), value).httpOnly(true)
                .secure(properties.isSecure()).sameSite(properties.getSameSite()).path(properties.getPath());
    }
}
