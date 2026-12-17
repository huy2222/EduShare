package org.example.edushare.config;

import org.example.edushare.feature.auth.entity.*;
import org.example.edushare.feature.auth.repository.*;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.entity.UserStatus;
import org.example.edushare.feature.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

@Component
@Profile("dev & !staging & !prod & !production")
@ConditionalOnProperty(prefix = "app.dev-admin", name = "enabled", havingValue = "true")
public class DevelopmentAdminInitializer implements ApplicationRunner {
    private final UserRepository users;
    private final RoleRepository roles;
    private final UserAuthProviderRepository providers;
    private final PasswordEncoder encoder;

    private final String email;
    private final String password;

    public DevelopmentAdminInitializer(UserRepository users, RoleRepository roles,
            UserAuthProviderRepository providers, PasswordEncoder encoder,
            @Value("${app.dev-admin.email:}") String email,
            @Value("${app.dev-admin.password:}") String password) {
        if (!StringUtils.hasText(email) || !StringUtils.hasText(password)) {
            throw new IllegalStateException("Development admin requires both email and password");
        }
        this.users = users;
        this.roles = roles;
        this.providers = providers;
        this.encoder = encoder;
        this.email = email.trim().toLowerCase(Locale.ROOT);
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (users.existsByEmail(email)) return;
        Role role = roles.findByName("ADMIN").orElseGet(() -> roles.save(Role.builder()
                .name("ADMIN").description("System administrator").permissions(new HashSet<>()).build()));
        User user = User.builder().email(email).password(encoder.encode(password))
                .status(UserStatus.ACTIVE).roles(new HashSet<>(Set.of(role))).build();
        user.attachProfile(org.example.edushare.feature.user.entity.Profile.builder().fullName("Quản trị viên").build());
        users.saveAndFlush(user);
        providers.save(UserAuthProvider.builder().user(user).provider(AuthProvider.LOCAL).build());
    }
}
