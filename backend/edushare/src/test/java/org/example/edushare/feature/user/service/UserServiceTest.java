package org.example.edushare.feature.user.service;

import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.auth.entity.Role;
import org.example.edushare.feature.auth.repository.RoleRepository;
import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.entity.UserStatus;
import org.example.edushare.feature.user.mapper.UserMapper;
import org.example.edushare.feature.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {
    @Mock UserRepository users;
    @Mock UserMapper mapper;
    @Mock RoleRepository roles;
    @Mock PasswordEncoder passwords;

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void getMyInfoRequiresAuthentication() {
        UserService service = new UserService(users, mapper, roles, passwords);

        assertThatThrownBy(service::getMyInfo)
                .isInstanceOf(AppException.class)
                .satisfies(error -> assertThat(((AppException) error).getErrorCode())
                        .isEqualTo(ErrorCode.UNAUTHENTICATED));
        verifyNoInteractions(users);
    }

    @Test
    void getMyInfoOmitsDisabledRolesAndRoleAuthorities() {
        var authentication = new UsernamePasswordAuthenticationToken("reader@example.com", "unused",
                List.of(new SimpleGrantedAuthority("ROLE_USER"),
                        new SimpleGrantedAuthority("DOCUMENT_VIEW")));
        SecurityContextHolder.getContext().setAuthentication(authentication);
        User user = User.builder().id("reader-id").email("reader@example.com")
                .status(UserStatus.ACTIVE)
                .roles(Set.of(Role.builder().name("USER").active(true).build(),
                        Role.builder().name("OLD_ROLE").active(false).build()))
                .build();
        user.attachProfile(Profile.builder().fullName("Reader").build());
        when(users.findByEmail("reader@example.com")).thenReturn(Optional.of(user));

        var result = new UserService(users, mapper, roles, passwords).getMyInfo();

        assertThat(result.getEmail()).isEqualTo("reader@example.com");
        assertThat(result.getFullName()).isEqualTo("Reader");
        assertThat(result.getRoles()).containsExactly("USER");
        assertThat(result.getPermissions()).containsExactly("DOCUMENT_VIEW");
    }
}
