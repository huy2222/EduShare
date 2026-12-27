package org.example.edushare.feature.user.mapper;

import org.example.edushare.feature.auth.dto.request.RegisterRequest;
import org.example.edushare.feature.auth.dto.response.RegisterResponse;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.dto.response.UserResponse;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Runtime mapper for authentication responses.
 *
 * This is intentionally a regular Spring component instead of a MapStruct
 * interface so the application does not depend on IDE annotation processing
 * to create the UserMapper bean.
 */
@Component
public class UserMapper {
    public User toUser(RegisterRequest request) {
        if (request == null) return null;
        return User.builder()
                .email(request.getEmail())
                .password(request.getPassword())
                .build();
    }

    public RegisterResponse toUserResponse(User user) {
        if (user == null) return null;
        String fullName = user.getProfile() == null ? null : user.getProfile().getFullName();
        return RegisterResponse.builder()
                .id(user.getId())
                .fullName(fullName)
                .email(user.getEmail())
                .status(user.getStatus())
                .createdAt(user.getCreatedAt())
                .build();
    }

    public UserResponse toAuthenticationUser(User user) {
        if (user == null) return null;
        return UserResponse.builder()
                .id(user.getId())
                .email(user.getEmail())
                .fullName(user.getProfile() == null ? null : user.getProfile().getFullName())
                .status(user.getStatus())
                .roles(user.getRoles() == null ? java.util.Set.of() : user.getRoles().stream()
                        .filter(role -> role.isActive()).map(role -> role.getName()).collect(Collectors.toSet()))
                .hasLocalPassword(user.getPassword() != null && !user.getPassword().isBlank())
                .build();
    }

    public List<RegisterResponse> toUserResponse(List<User> users) {
        return users == null ? List.of() : users.stream().map(this::toUserResponse).toList();
    }
}
