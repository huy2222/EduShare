package org.example.edushare.feature.admin.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.edushare.feature.admin.dto.*;
import org.example.edushare.feature.auth.entity.*;
import org.example.edushare.feature.auth.repository.*;
import org.example.edushare.feature.user.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Slf4j
@RequiredArgsConstructor
@Transactional(readOnly = true)
@PreAuthorize("@adminAuthorization.has('ACCESS_ROLE_VIEW', 'ACCESS_ROLE_CREATE', 'ACCESS_ROLE_UPDATE', 'ACCESS_ROLE_DELETE', 'PERMISSION_MANAGE')")
public class ManagedRoleService {
    private final RoleRepository roles;
    private final PermissionRepository permissions;
    private final UserRepository users;

    public record RolePage(List<ManagedRoleRow> items, int page, int size, long totalElements, long activeCount, long allCount) {}

    public RolePage search(String search, int page) {
        return search(search, null, page);
    }

    public RolePage search(String search, Boolean active, int page) {
        if (page < 0 || page > 1000000 || search.length() > 100) throw conflict("Tham số tìm kiếm không hợp lệ.");
        String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
        var result = roles.searchManaged(pattern, active, PageRequest.of(page, 10));
        long activeCount = roles.countManagedActive(pattern);
        long allCount = active == null ? result.getTotalElements() : roles.countManaged(pattern);
        return new RolePage(result.getContent(), result.getNumber(), result.getSize(), result.getTotalElements(), activeCount, allCount);
    }

    public record Detail(String id, String code, String displayName, String description, boolean active, Set<String> permissions) {}
    public Detail detail(String id) {
        Role role = find(id);
        return new Detail(role.getId(), role.getName(), role.getDisplayName(), role.getDescription(), role.isActive(),
                role.getName().equals("ADMIN") ? PermissionCatalog.availableCodes()
                        : role.getPermissions().stream().map(Permission::getName).collect(Collectors.toSet()));
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.has(#id == null ? 'ACCESS_ROLE_CREATE' : 'ACCESS_ROLE_UPDATE')")
    public Detail save(String id, ManagedRoleRequest request) {
        Role role = id == null ? new Role() : find(id);
        if (id != null) {
            protect(role);
            if (!role.getName().equals(request.code())) throw conflict("Không thể thay đổi mã vai trò.");
            if (!isCurrentAdmin()) {
                guardRoleScopeForNonAdmin(role, "Bạn không có quyền chỉnh sửa vai trò có phạm vi quyền vượt quá tài khoản của bạn.");
                if (role.isActive() && !request.active()) {
                    guardSelfLockoutOnDeactivate(role);
                }
            }
        }
        if (roles.existsByNameIgnoreCaseAndIdNot(request.code(), id == null ? "" : id)) throw conflict("Mã vai trò đã tồn tại.");
        role.setName(request.code()); role.setDisplayName(request.displayName().trim());
        role.setDescription(request.description() == null ? null : request.description().trim()); role.setActive(request.active());
        roles.saveAndFlush(role);
        audit("SAVE_ROLE", role);
        return detail(role.getId());
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.has('PERMISSION_MANAGE')")
    public Detail configure(String id, Set<String> codes) {
        Role role = find(id);
        if (role.getName().equals("ADMIN")) throw conflict("Không thể sửa quyền ADMIN.");
        Set<String> allowed = PermissionCatalog.assignableCodes();
        // Existing permissions outside this UI's catalogue are retained, never silently removed.
        Set<String> existing = role.getPermissions().stream().map(Permission::getName).collect(Collectors.toSet());
        if (codes.stream().anyMatch(code -> !allowed.contains(code) && !existing.contains(code))) throw conflict("Danh sách quyền không hợp lệ.");
        Set<String> targetCodes = new HashSet<>(codes);
        existing.stream().filter(code -> !allowed.contains(code)).forEach(targetCodes::add);
        if (!isCurrentAdmin()) {
            Set<String> actorGranted = currentGrantedPermissions();
            if (targetCodes.stream().anyMatch(code -> !existing.contains(code) && !actorGranted.contains(code))) {
                throw forbidden("Bạn không thể cấp quyền mà tài khoản của bạn không sở hữu.");
            }
            if (existing.stream().anyMatch(code -> !targetCodes.contains(code) && !actorGranted.contains(code))) {
                throw forbidden("Bạn không thể gỡ quyền vượt quá phạm vi quyền của tài khoản bạn.");
            }
            if (role.isActive() && !targetCodes.contains("PERMISSION_MANAGE")) {
                guardSelfLockoutOnPermissionRemoval(role);
            }
        }
        Set<Permission> selected = targetCodes.isEmpty() ? new HashSet<>() : new HashSet<>(permissions.findAllByNameIn(targetCodes));
        if (selected.size() != targetCodes.size()) throw conflict("Danh mục quyền chưa sẵn sàng. Vui lòng khởi động lại backend.");
        role.setPermissions(selected);
        roles.flush(); audit("CONFIGURE_PERMISSIONS", role);
        return detail(id);
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.has('ACCESS_ROLE_DELETE')")
    public void delete(String id) {
        Role role = find(id); protect(role);
        if (!isCurrentAdmin()) {
            guardRoleScopeForNonAdmin(role, "Bạn không có quyền xoá vai trò có phạm vi quyền vượt quá tài khoản của bạn.");
        }
        if (users.existsByRoles_Id(id)) throw conflict("Vai trò đang được gán cho người dùng. Hãy gỡ vai trò trước khi xoá.");
        roles.delete(role); roles.flush(); audit("DELETE_ROLE", role);
    }

    private boolean isCurrentAdmin() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    private Set<String> currentGrantedPermissions() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) return Set.of();
        return auth.getAuthorities().stream()
                .map(a -> a.getAuthority())
                .filter(a -> !a.startsWith("ROLE_"))
                .collect(Collectors.toSet());
    }

    private void guardRoleScopeForNonAdmin(Role role, String message) {
        Set<String> actorGranted = currentGrantedPermissions();
        boolean exceedsScope = role.getPermissions().stream()
                .map(Permission::getName)
                .anyMatch(code -> !actorGranted.contains(code));
        if (exceedsScope) {
            throw forbidden(message);
        }
    }

    private void guardSelfLockoutOnPermissionRemoval(Role targetRole) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) return;
        users.findForAuthorization(auth.getName()).ifPresent(actor -> {
            boolean holdsTarget = actor.getRoles().stream()
                    .anyMatch(r -> r.isActive() && targetRole.getId().equals(r.getId()));
            if (!holdsTarget) return;
            boolean hasOtherPermissionManage = actor.getRoles().stream()
                    .filter(r -> r.isActive() && !targetRole.getId().equals(r.getId()))
                    .flatMap(r -> r.getPermissions().stream())
                    .anyMatch(p -> "PERMISSION_MANAGE".equals(p.getName()));
            if (!hasOtherPermissionManage) {
                throw conflict("Không thể tự gỡ quyền cấu hình phân quyền khỏi vai trò duy nhất bạn đang sử dụng.");
            }
        });
    }

    private void guardSelfLockoutOnDeactivate(Role targetRole) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) return;
        users.findForAuthorization(auth.getName()).ifPresent(actor -> {
            boolean holdsTarget = actor.getRoles().stream()
                    .anyMatch(r -> r.isActive() && targetRole.getId().equals(r.getId()));
            if (!holdsTarget) return;
            boolean hasOtherAccessManager = actor.getRoles().stream()
                    .filter(r -> r.isActive() && !targetRole.getId().equals(r.getId()))
                    .flatMap(r -> r.getPermissions().stream())
                    .anyMatch(p -> Set.of("PERMISSION_MANAGE", "ACCESS_ROLE_UPDATE").contains(p.getName()));
            if (!hasOtherAccessManager) {
                throw conflict("Không thể tự ngừng kích hoạt vai trò duy nhất đang cấp quyền quản lý phân quyền cho bạn.");
            }
        });
    }

    private Role find(String id) { return roles.findWithPermissions(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Vai trò không tồn tại.")); }
    private void protect(Role role) {
        if (Set.of("ADMIN", "USER").contains(role.getName())) throw conflict("Vai trò hệ thống được bảo vệ và không thể chỉnh sửa.");
    }
    private ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT, message); }
    private ResponseStatusException forbidden(String message) { return new ResponseStatusException(HttpStatus.FORBIDDEN, message); }
    private void audit(String action, Role role) {
        log.info("Authorization change: action={}, actor={}, roleId={}, code={}", action,
                SecurityContextHolder.getContext().getAuthentication().getName(), role.getId(), role.getName());
    }
}
