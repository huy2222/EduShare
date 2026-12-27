package org.example.edushare.config;

import lombok.RequiredArgsConstructor;
import org.example.edushare.feature.auth.config.AuthCookieProperties;
import org.example.edushare.feature.auth.config.CorsProperties;
import org.example.edushare.feature.auth.config.RefreshTokenProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.net.URI;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@EnableConfigurationProperties({AuthCookieProperties.class, CorsProperties.class, RefreshTokenProperties.class})
@RequiredArgsConstructor
public class SecurityConfig {

    private static final String[] PUBLIC_ENDPOINTS = {
        "/auth/register", "/auth/verify-email", "/auth/resend-otp", "/auth/token",
        "/auth/introspect", "/auth/logout", "/auth/refresh", "/auth/google", "/auth/google/link",
        "/auth/forgot-password", "/auth/verify-password-reset-otp", "/auth/reset-password",
        "/api/v1/auth/register", "/api/v1/auth/verify-email", "/api/v1/auth/resend-otp",
        "/api/v1/auth/token", "/api/v1/auth/introspect", "/api/v1/auth/logout",
        "/api/v1/auth/refresh", "/api/v1/auth/google", "/api/v1/auth/google/link",
        "/api/v1/auth/forgot-password", "/api/v1/auth/verify-password-reset-otp",
        "/api/v1/auth/reset-password",
        "/api/auth/register", "/api/auth/verify-email", "/api/auth/resend-otp",
        "/api/auth/token", "/api/auth/logout", "/api/auth/refresh",
        "/api/auth/google", "/api/auth/google/link", "/api/auth/forgot-password",
        "/api/auth/verify-password-reset-otp", "/api/auth/reset-password"
    };
    private final CustomJwtDecoder customJwtDecoder;
    private final AccessBearerTokenResolver accessBearerTokenResolver;
    private final AuthCookieProperties cookieProperties;
    private final CorsProperties corsProperties;

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity httpSecurity) throws Exception {
        httpSecurity.authorizeHttpRequests(request -> request
                .requestMatchers(HttpMethod.GET, "/actuator/health/liveness", "/actuator/health/readiness")
                .permitAll()
                .requestMatchers("/actuator", "/actuator/**").denyAll()
                .requestMatchers(HttpMethod.GET, "/auth/csrf", "/api/auth/csrf", "/api/v1/auth/csrf")
                .permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/academic/**")
                .permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/posts/feed", "/api/v1/posts/*/feed")
                .permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/posts/*/comments", "/api/v1/posts/images/*/preview")
                .permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/library/documents", "/api/v1/library/documents/*",
                        "/api/v1/library/documents/*/comments", "/api/v1/library/documents/*/preview",
                        "/api/v1/library/subjects", "/api/v1/library/subjects/*")
                .permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/users/*/avatar", "/api/v1/users/*/cover",
                        "/api/v1/users/*/profile", "/api/v1/users/*/posts", "/api/v1/users/*/documents",
                        "/api/v1/users/*/quizzes", "/api/v1/users/*/friends")
                .permitAll()
                .requestMatchers(HttpMethod.POST, PUBLIC_ENDPOINTS).permitAll()
                .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html")
                .permitAll()
                .anyRequest()
                .authenticated());

        httpSecurity.oauth2ResourceServer(oauth2 -> oauth2.jwt(jwtConfigurer -> jwtConfigurer
                        .decoder(customJwtDecoder)
                        .jwtAuthenticationConverter(jwtAuthenticationConverter()))
                .bearerTokenResolver(accessBearerTokenResolver)
                .authenticationEntryPoint(new JwtAuthenticationEntryPoint()));

        CookieCsrfTokenRepository csrfRepository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrfRepository.setCookieName("XSRF-TOKEN");
        csrfRepository.setHeaderName("X-XSRF-TOKEN");
        csrfRepository.setCookiePath(cookieProperties.getPath());
        csrfRepository.setCookieCustomizer(builder -> builder
                .secure(cookieProperties.isSecure())
                .sameSite(cookieProperties.getSameSite()));

        httpSecurity
                .cors(Customizer.withDefaults())
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfRepository)
                        .withObjectPostProcessor(new org.springframework.security.config.ObjectPostProcessor<org.springframework.security.web.csrf.CsrfFilter>() {
                            @Override
                            public <O extends org.springframework.security.web.csrf.CsrfFilter> O postProcess(O filter) {
                                filter.setRequireCsrfProtectionMatcher(request ->
                                        org.springframework.security.web.csrf.CsrfFilter.DEFAULT_CSRF_MATCHER.matches(request)
                                                && (request.getHeader("Authorization") == null
                                                        || !request.getHeader("Authorization").startsWith("Bearer ")));
                                return filter;
                            }
                        }))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        return httpSecurity.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(Environment environment) {
        boolean deployed = environment.matchesProfiles("staging", "production", "prod");
        if (corsProperties.getAllowedOrigins().isEmpty()
                || corsProperties.getAllowedOrigins().stream().anyMatch(origin -> !validOrigin(origin, deployed))) {
            throw new IllegalStateException("CORS requires explicit origins and HTTPS on deployed profiles");
        }
        CorsConfiguration corsConfiguration = new CorsConfiguration();
        corsConfiguration.setAllowedOrigins(corsProperties.getAllowedOrigins());
        corsConfiguration.setAllowedHeaders(List.of(
                "Accept", "Authorization", "Content-Type", "X-XSRF-TOKEN", "X-CSRF-TOKEN"));
        corsConfiguration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        corsConfiguration.setAllowCredentials(true);
        corsConfiguration.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource urlBasedCorsConfigurationSource = new UrlBasedCorsConfigurationSource();
        urlBasedCorsConfigurationSource.registerCorsConfiguration("/**", corsConfiguration);
        return urlBasedCorsConfigurationSource;
    }

    static boolean validOrigin(String value, boolean deployed) {
        if (value == null || value.contains("*")) return false;
        try {
            URI origin = URI.create(value);
            return ("https".equals(origin.getScheme()) || (!deployed && "http".equals(origin.getScheme())))
                    && origin.getHost() != null && origin.getUserInfo() == null
                    && origin.getPort() != 0 && origin.getPort() <= 65535
                    && origin.getRawPath().isEmpty() && origin.getQuery() == null && origin.getFragment() == null;
        } catch (IllegalArgumentException invalidOrigin) {
            return false;
        }
    }

    @Bean
    JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter jwtGrantedAuthoritiesConverter = new JwtGrantedAuthoritiesConverter();
        jwtGrantedAuthoritiesConverter.setAuthorityPrefix("");
        JwtAuthenticationConverter jwtAuthenticationConverter = new JwtAuthenticationConverter();
        jwtAuthenticationConverter.setJwtGrantedAuthoritiesConverter(jwtGrantedAuthoritiesConverter);
        return jwtAuthenticationConverter;
    }

}
