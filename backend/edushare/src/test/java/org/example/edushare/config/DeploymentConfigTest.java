package org.example.edushare.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class DeploymentConfigTest {
    // Load profile files without JPA, a DataSource, or any external clients.
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withUserConfiguration(DeploymentConfig.class)
            .withPropertyValues("DB_URL=jdbc:mysql://db.invalid/test", "DB_USERNAME=test",
                    "spring.datasource.password=" + UUID.randomUUID(),
                    "jwt.signerKey=" + UUID.randomUUID() + UUID.randomUUID(),
                    "app.google.link-token-secret=" + UUID.randomUUID() + UUID.randomUUID(),
                    "OTP_HMAC_SECRET=" + UUID.randomUUID(), "CORS_ALLOWED_ORIGINS=https://app.invalid",
                    "JPA_DDL_AUTO=update", "AUTH_COOKIE_SECURE=false", "REFRESH_COOKIE_SECURE=false");

    @ParameterizedTest
    @ValueSource(strings = {"staging", "production"})
    void securesBothDeploymentProfiles(String profile) {
        context.withPropertyValues("spring.profiles.active=" + profile).run(application -> {
            assertThat(application).hasNotFailed().hasSingleBean(DeploymentConfig.class);
            var env = application.getEnvironment();
            assertThat(env.getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("validate");
            assertThat(env.getProperty("app.security.cookie.secure", Boolean.class)).isTrue();
            assertThat(env.getProperty("app.security.refresh-token.secure", Boolean.class)).isTrue();
        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"spring.jpa.hibernate.ddl-auto=update", "app.security.cookie.secure=false",
            "app.security.refresh-token.secure=false", "spring.sql.init.mode=always",
            "app.google.link-token-secret=", "app.otp.hmac-secret="})
    void rejectsUnsafeOverridesBeforeJdbc(String override) {
        context.withPropertyValues("spring.profiles.active=staging", override)
                .run(application -> assertThat(application).hasFailed());
    }

    @Test
    void rejectsMixedProfiles() {
        context.withPropertyValues("spring.profiles.active=production,dev")
                .run(application -> assertThat(application).hasFailed());
    }

    @Test
    void requiresAnExplicitOrigin() {
        for (String origin : new String[]{"*", "https://*.invalid", "https://app.invalid/path",
                "https://user@app.invalid", "null", ""}) {
            assertThat(SecurityConfig.validOrigin(origin, false)).isFalse();
        }
        assertThat(SecurityConfig.validOrigin("http://localhost:5173", false)).isTrue();
        assertThat(SecurityConfig.validOrigin("http://localhost:5173", true)).isFalse();
        assertThat(SecurityConfig.validOrigin("https://app.invalid:8443", true)).isTrue();
    }
}
