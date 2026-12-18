package org.example.edushare.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class FlywayMigrationConfigTest {
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withUserConfiguration(FlywayMigrationConfig.class)
            .withPropertyValues("spring.flyway.enabled=true",
                    "spring.datasource.url=jdbc:mysql://db.invalid/test", "spring.datasource.username=backend",
                    "spring.flyway.url=jdbc:mysql://db.invalid/test", "spring.flyway.user=migrator",
                    "spring.flyway.password=" + UUID.randomUUID(), "spring.flyway.locations=classpath:db/verified",
                    "spring.flyway.baseline-on-migrate=false", "spring.flyway.validate-on-migrate=true",
                    "spring.flyway.clean-disabled=true");

    @Test
    void acceptsSeparateCredentialsForTheSameDatabase() {
        context.run(app -> assertThat(app).hasNotFailed().hasSingleBean(FlywayMigrationConfig.class));
    }

    @ParameterizedTest
    @ValueSource(strings = {"spring.flyway.url=jdbc:mysql://other.invalid/test", "spring.flyway.user=backend",
            "spring.flyway.password=", "spring.flyway.baseline-on-migrate=true",
            "spring.flyway.locations=classpath:db/migration", "spring.flyway.clean-disabled=false",
            "spring.flyway.validate-on-migrate=false"})
    void rejectsUnsafeMigrationSettingsBeforeJdbc(String property) {
        context.withPropertyValues(property).run(app -> assertThat(app).hasFailed());
    }
}
