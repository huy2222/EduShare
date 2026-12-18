package org.example.edushare.config;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;

@Configuration(proxyBeanMethods = false)
@Profile("staging | production | prod")
class DeploymentConfig {
    // Reject unsafe overrides before creating a DataSource or an EntityManagerFactory.
    @Bean
    static BeanFactoryPostProcessor validateDeployment(Environment env) {
        return factory -> {
            if (env.matchesProfiles("dev", "test")) {
                throw new IllegalStateException("Deployment profiles cannot be combined with dev or test");
            }
            if (!"validate".equals(env.getProperty("spring.jpa.hibernate.ddl-auto"))
                    || !"validate".equals(env.getProperty("spring.jpa.properties.hibernate.hbm2ddl.auto", "validate"))
                    || env.containsProperty("spring.jpa.properties.jakarta.persistence.schema-generation.database.action")
                    || !"never".equals(env.getProperty("spring.sql.init.mode"))) {
                throw new IllegalStateException("Deployment requires Hibernate validate and disabled SQL initialization");
            }
            if (!env.getProperty("app.security.cookie.secure", Boolean.class, false)
                    || !env.getProperty("app.security.refresh-token.secure", Boolean.class, false)) {
                throw new IllegalStateException("Both deployment cookies must be Secure");
            }
            for (String key : new String[]{"spring.datasource.url", "spring.datasource.username",
                    "spring.datasource.password", "app.otp.hmac-secret", "cloudflare.r2.account-id",
                    "cloudflare.r2.access-key-id", "cloudflare.r2.secret-access-key", "cloudflare.r2.bucket-name"}) {
                if (!StringUtils.hasText(env.getProperty(key))) {
                    throw new IllegalStateException("Missing deployment property " + key);
                }
            }
            for (String key : new String[]{"jwt.signerKey", "app.google.link-token-secret"}) {
                String secret = env.getProperty(key);
                if (!StringUtils.hasText(secret) || secret.getBytes(StandardCharsets.UTF_8).length < 64) {
                    throw new IllegalStateException("HS512 requires at least 64 bytes for " + key);
                }
            }
        };
    }
}
