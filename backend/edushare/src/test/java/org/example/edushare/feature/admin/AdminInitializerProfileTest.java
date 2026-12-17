package org.example.edushare.feature.admin;

import org.example.edushare.config.DevelopmentAdminInitializer;
import org.example.edushare.feature.auth.repository.RoleRepository;
import org.example.edushare.feature.auth.repository.UserAuthProviderRepository;
import org.example.edushare.feature.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class AdminInitializerProfileTest {
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withUserConfiguration(DevelopmentAdminInitializer.class)
            .withBean(UserRepository.class, () -> mock(UserRepository.class))
            .withBean(RoleRepository.class, () -> mock(RoleRepository.class))
            .withBean(UserAuthProviderRepository.class, () -> mock(UserAuthProviderRepository.class))
            .withBean(PasswordEncoder.class, () -> mock(PasswordEncoder.class));

    @ParameterizedTest
    @ValueSource(strings = {"default", "prod", "production", "staging", "dev,staging", "dev,prod", "dev,production"})
    void refusesNonDevelopmentProfilesEvenWhenEnabled(String profiles) {
        context.withPropertyValues("spring.profiles.active=" + profiles, "app.dev-admin.enabled=true")
                .run(application -> assertThat(application).hasNotFailed()
                        .doesNotHaveBean(DevelopmentAdminInitializer.class));
    }

    @Test
    void doesNotRegisterWithoutAnActiveProfile() {
        context.withPropertyValues("app.dev-admin.enabled=true")
                .run(application -> assertThat(application).doesNotHaveBean(DevelopmentAdminInitializer.class));
    }

    @Test
    void doesNotRegisterForDevelopmentByDefault() {
        context.withPropertyValues("spring.profiles.active=dev")
                .run(application -> assertThat(application).doesNotHaveBean(DevelopmentAdminInitializer.class));
    }

    @Test
    void registersOnlyWhenConfiguredForDevelopment() {
        context.withPropertyValues("spring.profiles.active=dev", "app.dev-admin.enabled=true",
                        "app.dev-admin.email=developer@example.test",
                        "app.dev-admin.password=" + java.util.UUID.randomUUID())
                .run(application -> assertThat(application).hasSingleBean(DevelopmentAdminInitializer.class));
    }

    @Test
    void rejectsAnEnabledAccountWithoutPassword() {
        context.withPropertyValues("spring.profiles.active=dev", "app.dev-admin.enabled=true",
                        "app.dev-admin.email=developer@example.test")
                .run(application -> assertThat(application).hasFailed());
    }
}
