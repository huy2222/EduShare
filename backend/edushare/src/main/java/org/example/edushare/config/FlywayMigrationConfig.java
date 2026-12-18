package org.example.edushare.config;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.util.StringUtils;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "spring.flyway", name = "enabled", havingValue = "true")
class FlywayMigrationConfig {
    @Bean
    static BeanFactoryPostProcessor validateFlywaySettings(Environment env) {
        return factory -> {
            String appUrl = env.getProperty("spring.datasource.url", "");
            String migrationUser = env.getProperty("spring.flyway.user");
            if (!appUrl.startsWith("jdbc:mysql:") || !appUrl.equals(env.getProperty("spring.flyway.url"))) {
                throw new IllegalStateException("Flyway requires the same MySQL JDBC URL as the application");
            }
            if (!StringUtils.hasText(migrationUser) || migrationUser.equals(env.getProperty("spring.datasource.username"))
                    || !StringUtils.hasText(env.getProperty("spring.flyway.password"))) {
                throw new IllegalStateException("Flyway requires dedicated migration credentials");
            }
            if (!"classpath:db/verified".equals(env.getProperty("spring.flyway.locations"))
                    || env.getProperty("spring.flyway.baseline-on-migrate", Boolean.class, false)
                    || !env.getProperty("spring.flyway.validate-on-migrate", Boolean.class, false)
                    || !env.getProperty("spring.flyway.clean-disabled", Boolean.class, false)) {
                throw new IllegalStateException("Flyway requires the verified location, validation, and explicit baselining");
            }
        };
    }
}
