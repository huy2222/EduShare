import { hasPermission } from '../services/adminAccess'
import { useEffect, useMemo, useState } from 'react'
import { AdminIcon, Modal, Pagination } from './AdminUi'
import {
  listManagedRoles,
  listManagedPermissions,
  getManagedRole,
  saveManagedRole,
  configureManagedRole,
  deleteManagedRole,
} from '../services/accessApi'

const systemRole = (role) => ['ADMIN', 'USER'].includes(role.code)
const LEGACY_PERMISSION_LABELS = {
  APPROVE_DOCUMENT: 'Kiểm duyệt tài liệu (quyền gộp cũ)',
  APPROVE_POST: 'Kiểm duyệt bài viết (quyền gộp cũ)',
  CATALOG_VIEW: 'Xem danh mục đào tạo (quyền gộp cũ)',
  CATALOG_MANAGE: 'Quản lý danh mục đào tạo (quyền gộp cũ)',
}
const label = (role) =>
  role.displayName ||
  { ADMIN: 'Quản trị viên', USER: 'Người dùng', MODERATOR: 'Kiểm duyệt viên' }[
    role.code
  ] ||
  role.code

function AccessIcon({ name, size = 18 }) {
  const paths = {
    shield: <path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6l-8-3Z" />,
    shieldCheck: (
      <>
        <path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6l-8-3Z" />
        <path d="m8.5 12 2.2 2.2 4.8-5" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-1a6 6 0 0 1 16 0v1" />
      </>
    ),
    sliders: (
      <>
        <path d="M4 6h16M4 12h16M4 18h16" />
        <circle cx="9" cy="6" r="2" fill="#ffffff" />
        <circle cx="15" cy="12" r="2" fill="#ffffff" />
        <circle cx="11" cy="18" r="2" fill="#ffffff" />
      </>
    ),
    lock: (
      <>
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    edit: (
      <>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </>
    ),
    trash: <path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6" />,
    chevronDown: <path d="m6 9 6 6 6-6" />,
    chevronRight: <path d="m9 18 6-6-6-6" />,
    alert: (
      <>
        <path d="M12 3 2.5 20h19L12 3Z" />
        <path d="M12 9v5M12 17h.01" />
      </>
    ),
  }
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function roleVisual(code) {
  if (code === 'ADMIN') return { icon: 'shield', tone: 'admin' }
  if (code === 'MODERATOR') return { icon: 'shieldCheck', tone: 'moderator' }
  if (code === 'USER') return { icon: 'user', tone: 'user' }
  return { icon: 'sliders', tone: 'custom' }
}

export default function AdminAccess({
  renderUsers,
  currentUser = { roles: ['ADMIN'] },
  selectedRoleId,
  onSelectRole,
}) {
  const isAdmin = Boolean(currentUser?.roles?.includes('ADMIN'))
  const canCreate = hasPermission(currentUser, 'ACCESS_ROLE_CREATE')
  const canUpdate = hasPermission(currentUser, 'ACCESS_ROLE_UPDATE')
  const canDelete = hasPermission(currentUser, 'ACCESS_ROLE_DELETE')
  const canConfigure = hasPermission(currentUser, 'PERMISSION_MANAGE')
  const canTogglePermission = (code) => isAdmin || hasPermission(currentUser, code)
  const [tab, setTab] = useState('roles')
  const [data, setData] = useState({ items: [], totalElements: 0 })
  const [permissions, setPermissions] = useState([])
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(null)
  const [config, setConfig] = useState(null)
  const [configLoading, setConfigLoading] = useState(false)
  const [selected, setSelected] = useState([])
  const [permissionSearch, setPermissionSearch] = useState('')
  const [group, setGroup] = useState('')
  const [collapsedGroups, setCollapsedGroups] = useState(() => new Set())
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [modalError, setModalError] = useState('')

  useEffect(() => {
    let active = true
    if (tab !== 'roles' || config || selectedRoleId) return undefined
    const activeParam =
      statusFilter === 'active'
        ? true
        : statusFilter === 'inactive'
          ? false
          : undefined
    setLoading(true)
    const timer = setTimeout(
      () =>
        Promise.all([
          activeParam === undefined
            ? listManagedRoles(search, page)
            : listManagedRoles(search, page, activeParam),
          listManagedPermissions(),
        ])
          .then(([r, p]) => {
            if (active) {
              if (!r.result.items.length && page > 0) {
                setPage(Math.max(0, Math.ceil(r.result.totalElements / 10) - 1))
                return
              }
              setData(r.result)
              setPermissions(p.result)
              setError('')
            }
          })
          .catch((e) => {
            if (active) setError(e.message)
          })
          .finally(() => {
            if (active) setLoading(false)
          }),
      search ? 250 : 0,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [tab, page, search, statusFilter, reload, config, selectedRoleId])

  useEffect(() => {
    if (selectedRoleId === undefined) return undefined
    if (!selectedRoleId) {
      setConfig(null)
      setConfirmLeave(false)
      setConfigLoading(false)
      return undefined
    }
    if (config?.id === selectedRoleId) return undefined
    let active = true
    setConfigLoading(true)
    setError('')
    setNotice('')
    Promise.all([
      getManagedRole(selectedRoleId),
      permissions.length
        ? Promise.resolve({ result: permissions })
        : listManagedPermissions(),
    ])
      .then(([r, p]) => {
        if (!active) return
        setPermissions(p.result)
        setConfig(r.result)
        setSelected(r.result.permissions)
        setPermissionSearch('')
        setGroup('')
        setCollapsedGroups(new Set())
      })
      .catch((e) => {
        if (!active) return
        setConfig(null)
        setError(e.message)
      })
      .finally(() => {
        if (active) setConfigLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedRoleId])

  const closeConfig = () => {
    setConfirmLeave(false)
    setConfig(null)
    if (onSelectRole) onSelectRole(null)
  }

  const openRole = async (role, configure) => {
    if (configure && onSelectRole) {
      setError('')
      setNotice('')
      onSelectRole(role.id)
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const r = await getManagedRole(role.id)
      if (configure) {
        setConfig(r.result)
        setSelected(r.result.permissions)
        setPermissionSearch('')
        setGroup('')
        setCollapsedGroups(new Set())
      } else {
        setEditing({
          ...r.result,
          displayName: label(r.result),
          description: r.result.description || '',
        })
        setModalError('')
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setModalError('')
    try {
      await saveManagedRole(editing)
      setEditing(null)
      setNotice('Đã lưu vai trò.')
      setReload((n) => n + 1)
    } catch (e) {
      setModalError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const availablePermissions = useMemo(
    () => permissions.filter((p) => p.available !== false),
    [permissions],
  )
  const availableTotal = availablePermissions.length || permissions.length

  const visibleRoles = useMemo(() => {
    if (statusFilter === 'active') return data.items.filter((role) => role.active)
    if (statusFilter === 'inactive') return data.items.filter((role) => !role.active)
    return data.items
  }, [data.items, statusFilter])

  const activeRoleCount = useMemo(
    () => data.items.filter((role) => role.active).length,
    [data.items],
  )

  const dirty =
    Boolean(config) &&
    (selected.length !== config.permissions.length ||
      selected.some((code) => !config.permissions.includes(code)))

  const diffCounts = useMemo(() => {
    if (!config) return { added: 0, removed: 0 }
    const orig = new Set(config.permissions)
    const curr = new Set(selected)
    let added = 0
    let removed = 0
    curr.forEach((code) => { if (!orig.has(code)) added += 1 })
    orig.forEach((code) => { if (!curr.has(code)) removed += 1 })
    return { added, removed }
  }, [config, selected])

  const leaveConfig = () => {
    if (dirty) {
      setConfirmLeave(true)
      return
    }
    closeConfig()
  }

  const shown = permissions.filter(
    (p) =>
      (!group || p.group === group) &&
      `${p.name} ${p.code} ${p.description || ''}`
        .toLocaleLowerCase('vi')
        .includes(permissionSearch.toLocaleLowerCase('vi')),
  )
  const groups = [...new Set(permissions.map((p) => p.group))]

  const toggleGroup = (groupItems) => {
    const items = groupItems.filter(
      (p) => p.available !== false && canTogglePermission(p.code),
    )
    setSelected((old) =>
      items.every((p) => old.includes(p.code))
        ? old.filter((code) => !items.some((p) => p.code === code))
        : [...new Set([...old, ...items.map((p) => p.code)])],
    )
  }

  const toggleCollapseGroup = (groupName) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(groupName)) next.delete(groupName)
      else next.add(groupName)
      return next
    })
  }

  if (configLoading && !config) {
    return (
      <div className="admin-access-config" role="status">
        <p className="admin-empty">Đang tải cấu hình quyền…</p>
      </div>
    )
  }

  if (selectedRoleId && !config && error) {
    return (
      <div className="admin-access-config">
        <p role="alert" className="admin-error">
          {error}{' '}
          <button type="button" onClick={closeConfig}>
            Quay lại danh sách vai trò
          </button>
        </p>
      </div>
    )
  }

  if (config) {
    const readOnly = config.code === 'ADMIN' || !canConfigure
    const catalogCodeSet = new Set(permissions.map((p) => p.code))
    const legacyCodes = [...new Set([...(config.permissions || []), ...selected])].filter(
      (code) => !catalogCodeSet.has(code) && Object.hasOwn(LEGACY_PERMISSION_LABELS, code),
    )
    const selectedAvailableCount = selected.filter((code) =>
      permissions.some((p) => p.available !== false && p.code === code),
    ).length
    const visual = roleVisual(config.code)

    return (
      <div className="admin-access-config">
        <header className="admin-config-header">
          <div className="admin-config-header__main">
            <button
              type="button"
              className="admin-config-back"
              disabled={busy}
              onClick={leaveConfig}
            >
              <AdminIcon name="arrow" />
              <span>Danh sách vai trò</span>
            </button>
            <div className="admin-config-title-row">
              <span className={`admin-role-icon admin-role-icon--${visual.tone}`}>
                <AccessIcon name={visual.icon} size={20} />
              </span>
              <div className="admin-config-title-text">
                <h2>Cấu hình quyền: {label(config)}</h2>
                <div className="admin-config-badges">
                  <span className={`admin-badge status-${config.active ? 'ACTIVE' : 'INACTIVE'}`}>
                    {config.active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                  </span>
                  <span className="admin-config-count tabular-nums">
                    {selectedAvailableCount} / {availableTotal} quyền đang bật
                  </span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {readOnly && (
          <div className="admin-config-readonly" role="note">
            <AccessIcon name="lock" size={16} />
            <span>
              {config.code === 'ADMIN'
                ? 'Vai trò Quản trị viên được bảo vệ toàn quyền và không thể chỉnh sửa.'
                : 'Bạn đang ở chế độ chỉ xem quyền hạn của vai trò này.'}
            </span>
          </div>
        )}

        {error && (
          <p role="alert" className="admin-error">
            {error}
          </p>
        )}

        {notice && (
          <p role="status" className="admin-success">
            {notice}
          </p>
        )}

        <div className="admin-toolbar admin-access-toolbar">
          <label className="admin-search">
            <AdminIcon name="search" />
            <input
              aria-label="Tìm quyền"
              placeholder="Tìm tên hoặc mô tả quyền…"
              value={permissionSearch}
              onChange={(e) => setPermissionSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Nhóm quyền"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            <option value="">Tất cả nhóm</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <div className="admin-config-bulk-actions">
            <button
              type="button"
              disabled={
                busy ||
                readOnly ||
                !shown.some((p) => p.available !== false && canTogglePermission(p.code))
              }
              onClick={() =>
                setSelected((old) => [
                  ...new Set([
                    ...old,
                    ...shown
                      .filter((p) => p.available !== false && canTogglePermission(p.code))
                      .map((p) => p.code),
                  ]),
                ])
              }
            >
              Chọn quyền đang hiển thị
            </button>
            <button
              type="button"
              disabled={
                busy ||
                readOnly ||
                !shown.some((p) => canTogglePermission(p.code))
              }
              onClick={() =>
                setSelected((old) =>
                  old.filter(
                    (code) =>
                      !shown.some(
                        (p) => p.code === code && canTogglePermission(p.code),
                      ),
                  ),
                )
              }
            >
              Bỏ chọn
            </button>
          </div>
        </div>

        <section className="admin-perm-groups">
          {legacyCodes.length > 0 && (
            <section className="admin-perm-group">
              <header className="admin-perm-group__head">
                <div className="admin-perm-group__toggle">
                  <h3>Quyền gộp tương thích cũ</h3>
                  <span className="admin-perm-group__count tabular-nums">
                    {legacyCodes.filter((code) => selected.includes(code)).length}/{legacyCodes.length} đang gắn
                  </span>
                </div>
              </header>
              <div className="admin-perm-grid">
                {legacyCodes.map((code) => {
                  const checked = selected.includes(code)
                  const outOfScope = !canTogglePermission(code)
                  return (
                    <label
                      className={`admin-perm-item${checked ? ' is-checked' : ''}${outOfScope ? ' is-unavailable' : ''}`}
                      key={code}
                    >
                      <input
                        type="checkbox"
                        disabled={busy || readOnly || outOfScope}
                        checked={checked}
                        onChange={(e) =>
                          setSelected((old) =>
                            e.target.checked
                              ? [...old, code]
                              : old.filter((item) => item !== code),
                          )
                        }
                      />
                      <div className="admin-perm-item__body">
                        <div className="admin-perm-item__title">
                          <b>{LEGACY_PERMISSION_LABELS[code]}</b>
                          <span className="admin-badge admin-badge--muted">
                            Tương thích cũ
                          </span>
                        </div>
                        <small>
                          Bỏ chọn để gỡ quyền gộp cũ khỏi vai trò và chuyển sang dùng các quyền chi tiết bên dưới.
                        </small>
                      </div>
                    </label>
                  )
                })}
              </div>
            </section>
          )}
          {groups
            .filter((g) => shown.some((p) => p.group === g))
            .map((g) => {
              const items = shown.filter((p) => p.group === g)
              const availableItems = items.filter(
                (p) => p.available !== false && canTogglePermission(p.code),
              )
              const allSelected =
                availableItems.length > 0 &&
                availableItems.every((p) => selected.includes(p.code))
              const selectedInGroup = items.filter((p) => selected.includes(p.code)).length
              const isCollapsed = collapsedGroups.has(g)
              return (
                <section className="admin-perm-group" key={g}>
                  <header className="admin-perm-group__head">
                    <button
                      type="button"
                      className="admin-perm-group__toggle"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleCollapseGroup(g)}
                    >
                      <AccessIcon name={isCollapsed ? 'chevronRight' : 'chevronDown'} size={16} />
                      <h3>{g}</h3>
                      <span className="admin-perm-group__count tabular-nums">
                        {selectedInGroup}/{items.length} đã chọn
                      </span>
                    </button>
                    <button
                      type="button"
                      className="admin-perm-group__action"
                      disabled={busy || !availableItems.length || readOnly}
                      onClick={() => toggleGroup(items)}
                    >
                      {allSelected ? 'Bỏ chọn nhóm' : 'Chọn cả nhóm'}
                    </button>
                  </header>
                  {!isCollapsed && (
                    <div className="admin-perm-grid">
                      {items.map((p) => {
                        const checked = selected.includes(p.code)
                        const unavailable = p.available === false
                        const outOfScope = !readOnly && !unavailable && !canTogglePermission(p.code)
                        return (
                          <label
                            className={`admin-perm-item${checked ? ' is-checked' : ''}${unavailable || outOfScope ? ' is-unavailable' : ''}`}
                            key={p.code}
                          >
                            <input
                              type="checkbox"
                              disabled={busy || unavailable || readOnly || outOfScope}
                              checked={checked}
                              onChange={(e) =>
                                setSelected((old) =>
                                  e.target.checked
                                    ? [...old, p.code]
                                    : old.filter((code) => code !== p.code),
                                )
                              }
                            />
                            <div className="admin-perm-item__body">
                              <div className="admin-perm-item__title">
                                <b>{p.name}</b>
                                {unavailable && (
                                  <span className="admin-badge admin-badge--muted">
                                    Chưa triển khai
                                  </span>
                                )}
                                {outOfScope && (
                                  <span className="admin-badge admin-badge--muted">
                                    Ngoài phạm vi quyền
                                  </span>
                                )}
                              </div>
                              {p.description && <small>{p.description}</small>}
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </section>
              )
            })}
          {!shown.length && (
            <p className="admin-empty admin-perm-empty">Không có quyền phù hợp.</p>
          )}
        </section>

        <div className="admin-permission-save">
          <div className="admin-permission-save__summary">
            <strong className="tabular-nums">
              {selectedAvailableCount}/{availableTotal} quyền
            </strong>
            <span className={`admin-save-status${dirty ? ' is-dirty' : ''}`}>
              {dirty
                ? `Chưa lưu thay đổi (+${diffCounts.added} / −${diffCounts.removed})`
                : 'Đã đồng bộ'}
            </span>
          </div>
          <div className="admin-permission-save__actions">
            <button
              type="button"
              disabled={busy || !dirty}
              onClick={() => setSelected(config.permissions)}
            >
              Đặt lại
            </button>
            <button
              type="button"
              className="admin-primary"
              disabled={busy || !dirty || readOnly}
              onClick={async () => {
                setBusy(true)
                setError('')
                setNotice('')
                try {
                  const r = await configureManagedRole(config.id, selected)
                  setConfig(r.result)
                  setSelected(r.result.permissions)
                  setNotice('Đã cập nhật quyền. Áp dụng từ yêu cầu tiếp theo.')
                } catch (e) {
                  setError(e.message)
                } finally {
                  setBusy(false)
                }
              }}
            >
              {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </div>
        </div>

        {confirmLeave && (
          <Modal
            title="Rời khỏi cấu hình quyền?"
            busy={busy}
            onClose={() => setConfirmLeave(false)}
          >
            <p className="admin-modal-desc">
              Bạn đang có thay đổi quyền chưa lưu cho vai trò <b>{label(config)}</b>. Nếu rời đi, các thay đổi này sẽ bị hủy.
            </p>
            <div className="admin-modal-actions">
              <button type="button" onClick={() => setConfirmLeave(false)}>
                Ở lại
              </button>
              <button
                type="button"
                className="admin-danger"
                onClick={closeConfig}
              >
                Bỏ thay đổi
              </button>
            </div>
          </Modal>
        )}
      </div>
    )
  }

  return (
    <div className="admin-access-shell">
      <div className="admin-access-tabs" role="group" aria-label="Phân quyền">
        <button
          type="button"
          className={tab === 'roles' ? 'is-active' : ''}
          aria-pressed={tab === 'roles'}
          onClick={() => setTab('roles')}
        >
          Quản lý vai trò
        </button>
        <button
          type="button"
          className={tab === 'users' ? 'is-active' : ''}
          disabled={!hasPermission(currentUser, 'USER_VIEW', 'USER_ROLE_ASSIGN', 'USER_BAN')}
          aria-pressed={tab === 'users'}
          onClick={() => setTab('users')}
        >
          Phân quyền người dùng
        </button>
      </div>

      {tab === 'users' ? (
        renderUsers()
      ) : (
        <>
          <div className="admin-access-stats" aria-label="Tổng quan vai trò">
            <div className="admin-access-stat">
              <span>Tổng vai trò</span>
              <strong className="tabular-nums">{data.allCount ?? data.totalElements}</strong>
            </div>
            <div className="admin-access-stat">
              <span>Đang hoạt động</span>
              <strong className="tabular-nums">{data.activeCount ?? activeRoleCount}</strong>
            </div>
            <div className="admin-access-stat">
              <span>Quyền hệ thống</span>
              <strong className="tabular-nums">{availableTotal}</strong>
            </div>
          </div>

          <div className="admin-toolbar admin-access-toolbar">
            <label className="admin-search">
              <AdminIcon name="search" />
              <input
                aria-label="Tìm vai trò"
                placeholder="Tìm kiếm vai trò…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(0)
                }}
              />
            </label>
            <select
              aria-label="Trạng thái vai trò"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(0)
              }}
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="inactive">Ngừng hoạt động</option>
            </select>
            <button
              type="button"
              className="admin-primary admin-access-create"
              disabled={!canCreate}
              onClick={() => {
                setEditing({
                  code: '',
                  displayName: '',
                  description: '',
                  active: true,
                })
                setModalError('')
              }}
            >
              <AccessIcon name="plus" size={16} />
              <span>Tạo vai trò</span>
            </button>
          </div>

          {error && (
            <p role="alert" className="admin-error">
              {error}{' '}
              <button type="button" onClick={() => setReload((n) => n + 1)}>
                Thử lại
              </button>
            </p>
          )}
          {notice && (
            <p role="status" className="admin-success">
              {notice}
            </p>
          )}

          {loading ? (
            <div
              className="admin-role-grid"
              role="status"
              aria-label="Đang tải vai trò…"
            >
              {[0, 1, 2].map((index) => (
                <div className="admin-role-card admin-role-skeleton" key={index} aria-hidden="true">
                  <div className="admin-skeleton-head">
                    <span className="admin-skeleton-box admin-skeleton-box--icon" />
                    <span className="admin-skeleton-box admin-skeleton-box--title" />
                  </div>
                  <span className="admin-skeleton-box admin-skeleton-box--panel" />
                  <span className="admin-skeleton-box admin-skeleton-box--btn" />
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="admin-role-grid">
                {visibleRoles.map((role) => {
                  const count =
                    role.code === 'ADMIN'
                      ? availableTotal
                      : role.permissionCount
                  const percent = availableTotal
                    ? Math.min(100, (count / availableTotal) * 100)
                    : 0
                  const visual = roleVisual(role.code)
                  return (
                    <article className="admin-role-card" key={role.id}>
                      <header className="admin-role-card__head">
                        <span className={`admin-role-icon admin-role-icon--${visual.tone}`}>
                          <AccessIcon name={visual.icon} size={19} />
                        </span>
                        <h2>{label(role)}</h2>
                        <span
                          className={`admin-badge status-${role.active ? 'ACTIVE' : 'INACTIVE'}`}
                        >
                          {role.active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                        </span>
                      </header>

                      <div className="admin-role-metrics">
                        <div className="admin-role-metrics__row">
                          <span>Phạm vi quyền hạn</span>
                          <strong className="tabular-nums">
                            {count} / {availableTotal} quyền
                          </strong>
                        </div>
                        <div className="admin-progress admin-role-progress">
                          <span style={{ width: `${percent}%` }} />
                        </div>
                        <div className="admin-role-metrics__row">
                          <span>Quy mô áp dụng</span>
                          <strong className="tabular-nums">
                            {role.userCount.toLocaleString('vi-VN')} tài khoản
                          </strong>
                        </div>
                      </div>

                      <footer className="admin-role-card__foot">
                        {systemRole(role) ? (
                          <span className="admin-role-system">
                            <AccessIcon name="lock" size={13} />
                            <span>Vai trò hệ thống</span>
                          </span>
                        ) : (
                          <div className="admin-role-secondary-actions">
                            <button
                              type="button"
                              disabled={busy || !canUpdate}
                              onClick={() => openRole(role, false)}
                            >
                              <AccessIcon name="edit" size={14} />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              className="admin-danger-text"
                              disabled={busy || !canDelete}
                              onClick={() => {
                                setDeleting(role)
                                setModalError('')
                              }}
                            >
                              <AccessIcon name="trash" size={14} />
                              <span>Xoá</span>
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          className="admin-primary"
                          disabled={busy}
                          onClick={() => openRole(role, true)}
                        >
                          {role.code === 'ADMIN' || !canConfigure
                            ? 'Xem quyền'
                            : 'Điều chỉnh quyền'}
                        </button>
                      </footer>
                    </article>
                  )
                })}
              </div>
              {!visibleRoles.length && (
                <p className="admin-empty">Không tìm thấy vai trò.</p>
              )}
              <Pagination
                page={page}
                total={data.totalElements}
                onChange={setPage}
              />
            </>
          )}
        </>
      )}

      {editing && (
        <Modal
          title={editing.id ? 'Chỉnh sửa vai trò' : 'Tạo vai trò mới'}
          busy={busy}
          onClose={() => setEditing(null)}
        >
          <form onSubmit={save}>
            <fieldset disabled={busy} className="admin-form-fields">
              <label className="admin-field">
                Tên vai trò
                <input
                  required
                  maxLength="100"
                  placeholder="Ví dụ: Trợ giảng"
                  value={editing.displayName}
                  onChange={(e) =>
                    setEditing((v) => ({ ...v, displayName: e.target.value }))
                  }
                />
              </label>
              <label className="admin-field">
                Mã vai trò
                <input
                  required
                  className="admin-code-input"
                  pattern="[A-Z][A-Z0-9_]{1,99}"
                  maxLength="100"
                  disabled={!!editing.id}
                  placeholder="TEACHER_ASSISTANT"
                  value={editing.code}
                  onChange={(e) =>
                    setEditing((v) => ({
                      ...v,
                      code: e.target.value.toUpperCase(),
                    }))
                  }
                />
                <small>
                  Chữ in hoa, số, dấu gạch dưới. Mã cố định sau khi tạo.
                </small>
              </label>
              <label className="admin-field">
                Mô tả vai trò
                <textarea
                  maxLength="500"
                  rows="3"
                  placeholder="Ghi chú nội bộ về phạm vi vai trò…"
                  value={editing.description}
                  onChange={(e) =>
                    setEditing((v) => ({ ...v, description: e.target.value }))
                  }
                />
              </label>
              <label className="admin-checkbox admin-toggle-field">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) =>
                    setEditing((v) => ({ ...v, active: e.target.checked }))
                  }
                />
                <span>Kích hoạt vai trò</span>
              </label>
            </fieldset>
            {modalError && (
              <p role="alert" className="admin-error">
                {modalError}
              </p>
            )}
            <div className="admin-modal-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditing(null)}
              >
                Huỷ
              </button>
              <button className="admin-primary" disabled={busy}>
                {busy ? 'Đang lưu…' : 'Lưu vai trò'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <Modal
          title="Xoá vai trò"
          busy={busy}
          onClose={() => setDeleting(null)}
        >
          <p className="admin-modal-desc">
            Xoá vai trò <b>{label(deleting)}</b>? Chỉ có thể xoá vai trò chưa
            được gán cho tài khoản.
          </p>
          {deleting.userCount > 0 && (
            <div className="admin-modal-warning" role="note">
              <AccessIcon name="alert" size={16} />
              <span>
                Vai trò này hiện đang được gán cho{' '}
                <strong className="tabular-nums">
                  {deleting.userCount.toLocaleString('vi-VN')}
                </strong>{' '}
                tài khoản.
              </span>
            </div>
          )}
          {modalError && (
            <p role="alert" className="admin-error">
              {modalError}
            </p>
          )}
          <div className="admin-modal-actions">
            <button type="button" disabled={busy} onClick={() => setDeleting(null)}>
              Huỷ
            </button>
            <button
              type="button"
              className="admin-danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                setModalError('')
                try {
                  await deleteManagedRole(deleting.id)
                  setDeleting(null)
                  setNotice('Đã xoá vai trò.')
                  setReload((n) => n + 1)
                } catch (e) {
                  setModalError(e.message)
                } finally {
                  setBusy(false)
                }
              }}
            >
              Xác nhận xoá
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
