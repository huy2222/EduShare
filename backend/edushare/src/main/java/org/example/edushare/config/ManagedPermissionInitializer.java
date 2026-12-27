package org.example.edushare.config;

import lombok.RequiredArgsConstructor;
import org.example.edushare.feature.admin.service.PermissionCatalog;
import org.example.edushare.feature.auth.entity.Permission;
import org.example.edushare.feature.auth.repository.PermissionRepository;
import org.example.edushare.feature.auth.repository.RoleRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

@Component
@RequiredArgsConstructor
public class ManagedPermissionInitializer implements ApplicationRunner {
    private static final Set<String> DEFAULT_MODERATOR_PERMISSIONS = Set.of(
            "DOCUMENT_APPROVE",
            "DOCUMENT_REJECT",
            "DOCUMENT_HIDE",
            "POST_APPROVE",
            "POST_REJECT",
            "POST_HIDE",
            "REPORT_VIEW",
            "REPORT_REVIEW",
            "REPORT_RESOLVE",
            "COMMENT_MODERATE",
            "QUIZ_HIDE"
    );

    public static final Set<String> DEFAULT_USER_PERMISSIONS = Set.of(
            "DOCUMENT_VIEW",
            "DOCUMENT_UPLOAD",
            "DOCUMENT_DOWNLOAD",
            "DOCUMENT_EDIT_OWN",
            "DOCUMENT_DELETE_OWN",
            "POST_CREATE",
            "POST_EDIT_OWN",
            "POST_DELETE_OWN",
            "QUIZ_CREATE",
            "PROFILE_VIEW_OWN",
            "PROFILE_UPDATE_OWN"
    );

    private final PermissionRepository permissions;
    private final RoleRepository roles;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (var item : PermissionCatalog.ITEMS) {
            if (!item.available()) continue;
            var existing = permissions.findAllByNameIn(Set.of(item.code())).stream().findFirst();
            var permission = existing.orElseGet(() -> permissions.save(Permission.builder()
                    .name(item.code()).description(item.description()).build()));
            if (existing.isEmpty() && DEFAULT_MODERATOR_PERMISSIONS.contains(item.code())) {
                roles.findByName("MODERATOR").ifPresent(role -> role.getPermissions().add(permission));
            }
            if (existing.isEmpty() && DEFAULT_USER_PERMISSIONS.contains(item.code())) {
                roles.findByName("USER").ifPresent(role -> role.getPermissions().add(permission));
            }
        }
        // Keep legacy composite codes present in DB for backward compatibility with existing grants.
        for (String legacyCode : PermissionCatalog.LEGACY_COMPAT_CODES) {
            permissions.findAllByNameIn(Set.of(legacyCode)).stream().findFirst()
                    .orElseGet(() -> permissions.save(Permission.builder()
                            .name(legacyCode)
                            .description("Quyền gộp tương thích hệ thống cũ")
                            .build()));
        }
    }
}
