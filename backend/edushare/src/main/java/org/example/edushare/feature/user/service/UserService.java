package org.example.edushare.feature.user.service;


import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.auth.entity.Role;
import org.example.edushare.feature.auth.repository.RoleRepository;
import org.example.edushare.feature.user.ProfileUrls;
import org.example.edushare.feature.user.dto.response.UserResponse;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.mapper.UserMapper;
import org.example.edushare.feature.user.repository.UserRepository;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@FieldDefaults(level = lombok.AccessLevel.PRIVATE, makeFinal = true)
@Slf4j
public class UserService {
    UserRepository userRepository;
    UserMapper userMapper;
    RoleRepository roleRepository;
    PasswordEncoder passwordEncoder;

    @Transactional(readOnly = true)
    public UserResponse getMyInfo() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        User user = userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        var activeRoles = user.getRoles() == null
                ? java.util.List.<Role>of()
                : user.getRoles().stream().filter(Role::isActive).toList();
        Set<String> roles = activeRoles.stream().map(Role::getName).collect(Collectors.toUnmodifiableSet());
        java.util.List<String> roleDisplayNames = activeRoles.stream()
                .map(r -> r.getDisplayName() != null && !r.getDisplayName().isBlank() ? r.getDisplayName() : r.getName())
                .distinct()
                .toList();
        return UserResponse.builder()
                .id(user.getId())
                .email(user.getEmail())
                .fullName(user.getProfile() == null ? null : user.getProfile().getFullName())
                .avatarUrl(ProfileUrls.avatarUrl(user))
                .status(user.getStatus())
                .createdAt(user.getCreatedAt())
                .roles(roles)
                .roleDisplayNames(roleDisplayNames)
                .permissions(authentication.getAuthorities().stream().map(a -> a.getAuthority())
                        .filter(a -> !a.startsWith("ROLE_")).collect(Collectors.toSet()))
                .hasLocalPassword(user.getPassword() != null && !user.getPassword().isBlank())
                .build();
    }

//    public UserResponse createUser(UserCreationRequest request) {
//        log.info("User service create");
//        User user = userMapper.toUser(request);
//        user.setPassword(passwordEncoder.encode(request.getPassword()));
//
//        Role role = roleRepository.findByName("USER").orElseThrow(() -> new RuntimeException("Role not found"));
//        user.setRoles(new HashSet<>(List.of(role)));
//
//        try {
//            user = userRepository.save(user);
//        } catch (DataIntegrityViolationException e) {
//            throw new AppException(ErrorCode.USER_EXISTED);
//        }
//
//        return userMapper.toUserResponse(user);
//    }

//    public UserResponse updateUser(String userId, UserUpdateRequest request) {
//        User user = userRepository.findById(userId).orElseThrow(() -> new RuntimeException("User not found"));
//        userMapper.updateUser(user, request);
//
//        user.setPassword(passwordEncoder.encode(request.getPassword()));
//        var roles = roleRepository.findAllById(request.getRoles());
//        user.setRoles(new HashSet<>(roles));
//        log.info("Updating user with ROLES: {}", roles);
//        return userMapper.toUserResponse(userRepository.save(user));
//    }
//
//    public UserResponse getMyInfo() {
//        var securityContext = SecurityContextHolder.getContext();
//        String username = securityContext.getAuthentication().getName();
//        User user =
//                userRepository.findByUsername(username).orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
//        return userMapper.toUserResponse(user);
//    }
//
//    public void deleteUser(String userId) {
//        userRepository.deleteById(userId);
//    }
//
//    @PreAuthorize("hasRole('ADMIN')")
//    //    @PreAuthorize("hasAuthority('APPROVE_POST')")
//    public List<UserResponse> getUsers() {
//        return userMapper.toUserResponse(userRepository.findAll());
//    }
//
//    @PostAuthorize("returnObject.username == authentication.name")
//    public UserResponse getUser(String id) {
//        return userMapper.toUserResponse(
//                userRepository.findById(id).orElseThrow(() -> new RuntimeException("User not found")));
//    }
}
