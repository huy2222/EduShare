package org.example.edushare.feature.admin;

import org.example.edushare.config.ManagedPermissionInitializer;
import org.example.edushare.feature.admin.dto.*;
import org.example.edushare.feature.admin.service.*;
import org.example.edushare.feature.auth.entity.*;
import org.example.edushare.feature.auth.repository.*;
import org.example.edushare.feature.auth.service.CurrentAccountService;
import org.example.edushare.feature.user.entity.*;
import org.example.edushare.feature.user.repository.UserRepository;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import static org.assertj.core.api.Assertions.*;

@DataJpaTest
@Import({org.example.edushare.feature.admin.service.AdminAuthorization.class, ManagedRoleService.class, AdminService.class, CurrentAccountService.class, ManagedPermissionInitializer.class, AdminServiceTest.Security.class})
@WithMockUser(username = "admin", roles = "ADMIN")
class ManagedRoleServiceTest {
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    org.example.edushare.feature.auth.service.RefreshTokenService refreshTokenService;
    @Autowired ManagedRoleService service;
    @Autowired ManagedPermissionInitializer initializer;
    @Autowired RoleRepository roles;
    @Autowired PermissionRepository permissions;
    @Autowired UserRepository users;
    @Autowired CurrentAccountService accounts;
    @Autowired AdminService admin;

    @BeforeEach void seed() { initializer.run(null); }

    private Role role(String code) {
        return roles.saveAndFlush(Role.builder().name(code).permissions(new HashSet<>()).build());
    }
    private User user(String email, Role role) {
        return users.saveAndFlush(User.builder().email(email).status(UserStatus.ACTIVE).roles(new HashSet<>(Set.of(role))).build());
    }

    @Test void createsSearchableRoleAndImmutableCode() {
        var created = service.save(null, new ManagedRoleRequest("ASSISTANT", "Trợ giảng", "Mô tả", true));
        assertThat(service.search("trợ", 0).items()).hasSize(1);
        assertThatThrownBy(() -> service.save(null, new ManagedRoleRequest("ASSISTANT", "Trùng", "", true))).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.save(created.id(), new ManagedRoleRequest("NEW_CODE", "Tên mới", "", true))).isInstanceOf(ResponseStatusException.class);
        assertThat(service.save(created.id(), new ManagedRoleRequest("ASSISTANT", "Tên mới", "", false)).active()).isFalse();
        service.delete(created.id());
        assertThat(roles.findById(created.id())).isEmpty();
    }

    @Test void configuresPermissionsAndDisablesExistingSessionsWithoutRemovingAssignments() {
        Role role = role("ASSISTANT");
        User user = user("assistant@example.com", role);
        service.configure(role.getId(), Set.of("USER_VIEW", "CATALOG_VIEW"));
        assertThat(accounts.scope(user.getEmail())).contains("USER_VIEW", "CATALOG_VIEW");
        assertThat(service.search("ASSISTANT", 0).items().getFirst().userCount()).isEqualTo(1);
        service.configure(role.getId(), Set.of("CATALOG_VIEW"));
        assertThat(accounts.scope(user.getEmail())).doesNotContain("USER_VIEW");
        service.save(role.getId(), new ManagedRoleRequest("ASSISTANT", "Trợ giảng", "", false));
        assertThat(accounts.scope(user.getEmail())).isEmpty();
        assertThat(user.getRoles()).contains(role);
        assertThatThrownBy(() -> service.delete(role.getId())).isInstanceOf(ResponseStatusException.class);
        service.save(role.getId(), new ManagedRoleRequest("ASSISTANT", "Trợ giảng", "", true));
        assertThat(accounts.scope(user.getEmail())).contains("CATALOG_VIEW");
    }

    @Test void protectsSystemRolesAndRejectsUnknownPermissions() {
        Role root = role("ADMIN"); Role normal = role("USER"); Role custom = role("CUSTOM");
        assertThatThrownBy(() -> service.configure(root.getId(), Set.of())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.delete(normal.getId())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.save(root.getId(), new ManagedRoleRequest("ADMIN", "Admin", "", false))).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.configure(custom.getId(), Set.of("UNKNOWN"))).isInstanceOf(ResponseStatusException.class);
    }

    @Test void seedsExistingModeratorPermissionOnceAndKeepsLaterChanges() {
        // Initializer is idempotent: removed grants must not be restored on startup.
        Role moderator = role("MODERATOR");
        initializer.run(null);
        service.configure(moderator.getId(), Set.of("USER_VIEW"));
        initializer.run(null);
        assertThat(service.detail(moderator.getId()).permissions()).containsExactly("USER_VIEW");
    }

    @Test @WithMockUser(roles = "USER") void rejectsNonAdminManagement() {
        assertThatThrownBy(() -> service.search("", 0)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.save(null, new ManagedRoleRequest("ASSISTANT", "Trợ giảng", "", true))).isInstanceOf(AccessDeniedException.class);
    }

    @Test @WithMockUser(username = "creator", authorities = {"ACCESS_ROLE_CREATE"})
    void roleCreationDoesNotGrantPermissionConfigurationOrDeletion() {
        var created = service.save(null, new ManagedRoleRequest("CREATED", "Vai trò mới", "", true));
        assertThat(service.detail(created.id()).permissions()).isEmpty();
        assertThatThrownBy(() -> service.configure(created.id(), Set.of("USER_BAN"))).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.delete(created.id())).isInstanceOf(AccessDeniedException.class);
    }

    @Test @WithMockUser(username = "facultycreator", authorities = {"FACULTY_CREATE"})
    void facultyCreateDoesNotGrantUpdateOrDeleteOrOtherCatalogs() {
        admin.saveFaculty(null, new CatalogRequest("ONLYCREATE", "Khoa mới", "", null, null, null));
        assertThatThrownBy(() -> admin.saveFaculty("anything", new CatalogRequest("OTHER", "Sửa", "", null, null, null)))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> admin.deleteFaculty("anything")).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> admin.saveMajor(null, new CatalogRequest("OTHER", "Ngành", "", "f", null, null)))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Autowired AdminAuthorization authorization;
    @Test @WithMockUser(authorities = "DOCUMENT_APPROVE")
    void approvalPermissionDoesNotAllowRejectingOrHiding() {
        assertThat(authorization.documentAction(org.example.edushare.feature.document.entity.ModerationAction.APPROVED)).isTrue();
        assertThat(authorization.documentAction(org.example.edushare.feature.document.entity.ModerationAction.REJECTED)).isFalse();
        assertThat(authorization.documentAction(org.example.edushare.feature.document.entity.ModerationAction.HIDDEN)).isFalse();
    }

    @Test void unavailableRightsCannotBeAssignedAndUserPermissionsCanBeConfigured() {
        Role custom = role("CUSTOM"); Role normal = role("USER");
        assertThatThrownBy(() -> service.configure(custom.getId(), Set.of("USER_UPDATE"))).isInstanceOf(ResponseStatusException.class);
        service.configure(custom.getId(), Set.of("REPORT_VIEW"));
        assertThat(service.detail(custom.getId()).permissions()).containsExactly("REPORT_VIEW");
        service.configure(normal.getId(), Set.of("DOCUMENT_VIEW", "DOCUMENT_UPLOAD"));
        assertThat(service.detail(normal.getId()).permissions()).containsExactlyInAnyOrder("DOCUMENT_VIEW", "DOCUMENT_UPLOAD");
    }

    @Test @WithMockUser(username = "delegate", authorities = {"USER_VIEW", "USER_ROLE_ASSIGN"})
    void enforcesSeparateBanPermissionAndProtectsAdminAssignment() {
        Role normal = role("USER"); role("ADMIN"); Role inactive = role("INACTIVE_ROLE"); inactive.setActive(false); roles.flush();
        User target = user("target@example.com", normal);
        assertThat(admin.users("target", "", null, 0).getTotalElements()).isEqualTo(1);
        assertThatThrownBy(() -> admin.updateUser(target.getId(), new UserAccessRequest(Set.of("USER"), UserStatus.BANNED))).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> admin.updateUser(target.getId(), new UserAccessRequest(Set.of("ADMIN"), UserStatus.ACTIVE))).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> admin.updateUser(target.getId(), new UserAccessRequest(Set.of("INACTIVE_ROLE"), UserStatus.ACTIVE))).isInstanceOf(ResponseStatusException.class);
    }

    @Test void permissionCatalogHasNoUnavailableOrLegacyGroupItemsAndIncludesNewRights() {
        assertThat(PermissionCatalog.ITEMS).noneMatch(item -> !item.available());
        assertThat(PermissionCatalog.ITEMS).noneMatch(item -> "Quyền gộp tương thích".equals(item.group()));
        assertThat(PermissionCatalog.availableCodes()).contains(
                "DOCUMENT_DOWNLOAD",
                "POST_CREATE", "POST_EDIT_OWN", "POST_DELETE_OWN",
                "COMMENT_MODERATE",
                "QUIZ_CREATE", "QUIZ_HIDE"
        );
        Role active = role("ACTIVE_ROLE");
        Role inactive = role("INACTIVE_CUSTOM");
        inactive.setActive(false);
        roles.saveAndFlush(inactive);
        var page = service.search("", 0);
        assertThat(page.totalElements()).isGreaterThanOrEqualTo(2);
        assertThat(page.activeCount()).isLessThan(page.totalElements());
        assertThat(page.items()).anyMatch(r -> r.id().equals(active.getId()));
    }

    @Test @WithMockUser(username = "delegate-self@example.com", authorities = {"PERMISSION_MANAGE", "ACCESS_ROLE_UPDATE"})
    void nonAdminCannotLockSelfOutByRemovingPermissionManageOrDeactivatingSoleRole() {
        Role delegateRole = role("ACCESS_DELEGATE");
        service.configure(delegateRole.getId(), Set.of("PERMISSION_MANAGE", "ACCESS_ROLE_UPDATE"));
        user("delegate-self@example.com", delegateRole);

        assertThatThrownBy(() -> service.configure(delegateRole.getId(), Set.of("ACCESS_ROLE_UPDATE")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("tự gỡ quyền");
        assertThatThrownBy(() -> service.save(delegateRole.getId(), new ManagedRoleRequest("ACCESS_DELEGATE", "Delegate", "", false)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("tự ngừng kích hoạt");
    }

    @Test
    void doesNotRestoreRemovedDefaultUserPermissionsOnRestart() {
        Role normal = role("USER");
        service.configure(normal.getId(), Set.of("DOCUMENT_VIEW", "PROFILE_VIEW_OWN"));
        initializer.run(null);
        assertThat(service.detail(normal.getId()).permissions())
                .containsExactlyInAnyOrder("DOCUMENT_VIEW", "PROFILE_VIEW_OWN")
                .doesNotContain("DOCUMENT_UPLOAD", "POST_CREATE");
    }

    @Test
    void filtersManagedRolesByActiveStatusOnServerAndRetainsOutsideCatalogPermissions() {
        Role active = role("SERVER_ACTIVE");
        Role inactive = role("SERVER_INACTIVE");
        inactive.setActive(false);
        Permission outside = permissions.saveAndFlush(Permission.builder().name("CUSTOM_EXTERNAL").description("External").build());
        active.getPermissions().add(outside);
        roles.saveAndFlush(active);
        roles.saveAndFlush(inactive);

        var onlyActive = service.search("SERVER_", true, 0);
        assertThat(onlyActive.items()).extracting(ManagedRoleRow::code).containsExactly("SERVER_ACTIVE");
        assertThat(onlyActive.totalElements()).isEqualTo(1);
        assertThat(onlyActive.allCount()).isEqualTo(2);
        assertThat(onlyActive.activeCount()).isEqualTo(1);

        var onlyInactive = service.search("SERVER_", false, 0);
        assertThat(onlyInactive.items()).extracting(ManagedRoleRow::code).containsExactly("SERVER_INACTIVE");
        assertThat(onlyInactive.totalElements()).isEqualTo(1);
        assertThat(onlyInactive.allCount()).isEqualTo(2);

        service.configure(active.getId(), Set.of("USER_VIEW"));
        assertThat(service.detail(active.getId()).permissions()).containsExactlyInAnyOrder("USER_VIEW", "CUSTOM_EXTERNAL");
    }

    @Test @WithMockUser(username = "perm-delegate@example.com", authorities = {"PERMISSION_MANAGE", "ACCESS_ROLE_UPDATE", "ACCESS_ROLE_DELETE"})
    void nonAdminCannotEscalateOrTamperWithRolesBeyondOwnPermissions() {
        Permission docApprove = permissions.findAllByNameIn(Set.of("DOCUMENT_APPROVE")).getFirst();
        Permission permManage = permissions.findAllByNameIn(Set.of("PERMISSION_MANAGE")).getFirst();
        Role higher = roles.saveAndFlush(Role.builder()
                .name("HIGHER_MOD")
                .permissions(new HashSet<>(Set.of(docApprove)))
                .build());
        Role own = roles.saveAndFlush(Role.builder()
                .name("DELEGATE_ONLY")
                .permissions(new HashSet<>(Set.of(permManage)))
                .build());

        assertThatThrownBy(() -> service.configure(own.getId(), Set.of("PERMISSION_MANAGE", "DOCUMENT_APPROVE")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("không sở hữu");
        assertThatThrownBy(() -> service.configure(higher.getId(), Set.of()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("vượt quá phạm vi");
        assertThatThrownBy(() -> service.save(higher.getId(), new ManagedRoleRequest("HIGHER_MOD", "Sửa", "", false)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("vượt quá");
        assertThatThrownBy(() -> service.delete(higher.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("vượt quá");
    }

    @Test @WithMockUser(username = "assign-delegate@example.com", authorities = {"USER_ROLE_ASSIGN"})
    void userRoleAssignCanListUsersButCannotAssignOrRemoveHigherPrivilegeRoles() {
        Role normal = role("USER");
        Permission permManage = permissions.findAllByNameIn(Set.of("PERMISSION_MANAGE")).getFirst();
        Role elevated = roles.saveAndFlush(Role.builder()
                .name("ACCESS_BOSS")
                .permissions(new HashSet<>(Set.of(permManage)))
                .build());
        User target = user("student-target@example.com", normal);
        User boss = user("boss-target@example.com", elevated);

        assertThat(admin.users("student-target", "", null, 0).getTotalElements()).isEqualTo(1);
        assertThat(admin.roleOptions()).isNotEmpty();
        assertThatThrownBy(() -> admin.updateUser(target.getId(), new UserAccessRequest(Set.of("USER", "ACCESS_BOSS"), UserStatus.ACTIVE)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("vượt quá phạm vi");
        assertThatThrownBy(() -> admin.updateUser(boss.getId(), new UserAccessRequest(Set.of("USER"), UserStatus.ACTIVE)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("vượt quá phạm vi");
    }

    @Test @WithMockUser(username = "ban-delegate@example.com", authorities = {"USER_BAN"})
    void userBanCanListUsersAndBanOrdinaryUserButNotHigherAccessManager() {
        Role normal = role("USER");
        Permission permManage = permissions.findAllByNameIn(Set.of("PERMISSION_MANAGE")).getFirst();
        Role elevated = roles.saveAndFlush(Role.builder()
                .name("ACCESS_MANAGER")
                .permissions(new HashSet<>(Set.of(permManage)))
                .build());
        User ordinary = user("ordinary@example.com", normal);
        User manager = user("manager@example.com", elevated);

        assertThat(admin.users("ordinary", "", null, 0).getTotalElements()).isEqualTo(1);
        assertThat(admin.updateUser(ordinary.getId(), new UserAccessRequest(Set.of("USER"), UserStatus.BANNED)).getStatus())
                .isEqualTo(UserStatus.BANNED);
        assertThatThrownBy(() -> admin.updateUser(manager.getId(), new UserAccessRequest(Set.of("ACCESS_MANAGER"), UserStatus.BANNED)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("phân quyền cao hơn");
    }

    @Test @WithMockUser(authorities = {"QUIZ_HIDE", "MAJOR_VIEW"})
    void enforcesTargetSpecificReportRestoreAndAllowsFilterOptionsForMajorView() {
        assertThat(authorization.canRestoreReportTarget(org.example.edushare.feature.report.entity.ReportTargetType.QUIZ)).isTrue();
        assertThat(authorization.canRestoreReportTarget(org.example.edushare.feature.report.entity.ReportTargetType.DOCUMENT)).isFalse();
        assertThat(authorization.canRestoreReportTarget(org.example.edushare.feature.report.entity.ReportTargetType.POST)).isFalse();
        assertThat(authorization.canRestoreReportTarget(org.example.edushare.feature.report.entity.ReportTargetType.COMMENT)).isFalse();

        assertThat(authorization.catalog("faculties", true)).isTrue();
        assertThat(authorization.catalog("faculties", false)).isFalse();
    }
}
