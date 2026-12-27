import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import AdminAccess from './AdminAccess'
import * as api from '../services/accessApi'

vi.mock('../services/accessApi', () => ({
  listManagedRoles: vi.fn(),
  listManagedPermissions: vi.fn(),
  getManagedRole: vi.fn(),
  saveManagedRole: vi.fn(),
  configureManagedRole: vi.fn(),
  deleteManagedRole: vi.fn(),
}))
const permissions = [
  {
    code: 'USER_VIEW',
    name: 'Xem người dùng',
    group: 'Người dùng',
    description: 'Xem danh sách',
  },
  {
    code: 'USER_BAN',
    name: 'Khoá tài khoản',
    group: 'Người dùng',
    description: 'Khoá / mở',
  },
  {
    code: 'CATALOG_VIEW',
    name: 'Xem danh mục',
    group: 'Danh mục',
    description: 'Xem khoa',
  },
]
const role = {
  id: 'r1',
  code: 'ASSISTANT',
  displayName: 'Trợ giảng',
  description: 'Hỗ trợ',
  active: true,
  userCount: 12,
  permissionCount: 1,
}
beforeEach(() => {
  vi.resetAllMocks()
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  api.listManagedRoles.mockResolvedValue({
    result: { items: [role], totalElements: 1 },
  })
  api.listManagedPermissions.mockResolvedValue({ result: permissions })
  api.getManagedRole.mockResolvedValue({
    result: { ...role, permissions: ['CATALOG_VIEW'] },
  })
})

it('creates a role with an immutable code and activation state', async () => {
  api.saveManagedRole.mockResolvedValue({})
  render(<AdminAccess renderUsers={() => null} />)
  fireEvent.click(screen.getByRole('button', { name: 'Tạo vai trò' }))
  fireEvent.change(screen.getByLabelText('Tên vai trò'), {
    target: { value: 'Trợ giảng mới' },
  })
  fireEvent.change(screen.getByLabelText(/Mã vai trò/), {
    target: { value: 'assistant_new' },
  })
  fireEvent.click(screen.getByLabelText('Kích hoạt vai trò'))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu vai trò' }))
  await waitFor(() =>
    expect(api.saveManagedRole).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'ASSISTANT_NEW',
        displayName: 'Trợ giảng mới',
        active: false,
      }),
    ),
  )
  expect(await screen.findByText('Đã lưu vai trò.')).toBeInTheDocument()
})

it('saves one atomic permission set and preserves permissions outside the current filter', async () => {
  api.configureManagedRole.mockImplementation((id, selected) =>
    Promise.resolve({ result: { ...role, permissions: selected } }),
  )
  render(<AdminAccess renderUsers={() => null} />)
  fireEvent.click(
    await screen.findByRole('button', { name: 'Điều chỉnh quyền' }),
  )
  fireEvent.change(await screen.findByLabelText('Nhóm quyền'), {
    target: { value: 'Người dùng' },
  })
  fireEvent.click(
    screen.getByRole('button', { name: 'Chọn quyền đang hiển thị' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() =>
    expect(api.configureManagedRole).toHaveBeenCalledWith(
      'r1',
      expect.arrayContaining(['CATALOG_VIEW', 'USER_VIEW', 'USER_BAN']),
    ),
  )
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Đã cập nhật quyền',
  )
})

it('toggles only visible available group permissions and preserves the rest', async () => {
  api.listManagedPermissions.mockResolvedValue({
    result: [...permissions, { code: 'LOCKED', name: 'Giới hạn', group: 'Người dùng', available: false }],
  })
  render(<AdminAccess renderUsers={() => null} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Điều chỉnh quyền' }))
  const search = await screen.findByLabelText('Tìm quyền')
  const checkbox = (name) => screen.getByRole('checkbox', { name })
  const toggle = () => fireEvent.click(screen.getAllByRole('button', { name: /Chọn cả nhóm|Bỏ chọn nhóm/ })[0])
  fireEvent.click(checkbox(/Xem người dùng/))
  toggle()
  expect(checkbox(/Xem người dùng/)).toBeChecked()
  expect(checkbox(/Khoá tài khoản/)).toBeChecked()
  expect(checkbox(/Giới hạn/)).not.toBeChecked()
  expect(checkbox(/Xem danh mục/)).toBeChecked()

  fireEvent.change(search, { target: { value: 'USER_BAN' } })
  toggle()
  fireEvent.change(search, { target: { value: '' } })
  expect(checkbox(/Khoá tài khoản/)).not.toBeChecked()
  expect(checkbox(/Xem người dùng/)).toBeChecked()
  expect(checkbox(/Xem danh mục/)).toBeChecked()
  toggle()
  toggle()
  expect(checkbox(/Xem người dùng/)).not.toBeChecked()
  expect(checkbox(/Khoá tài khoản/)).not.toBeChecked()
  expect(checkbox(/Xem danh mục/)).toBeChecked()
})

it('protects ADMIN controls and displays backend delete conflicts', async () => {
  api.listManagedRoles.mockResolvedValue({
    result: {
      items: [{ ...role, code: 'ADMIN', displayName: 'Quản trị viên' }],
      totalElements: 1,
    },
  })
  api.getManagedRole.mockResolvedValue({
    result: {
      ...role,
      code: 'ADMIN',
      displayName: 'Quản trị viên',
      permissions: permissions.map((p) => p.code),
    },
  })
  render(<AdminAccess renderUsers={() => null} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Xem quyền' }))
  expect(
    (await screen.findAllByRole('checkbox')).every((input) => input.disabled),
  ).toBe(true)
  expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled()
})

it('keeps delete confirmation open when the role is assigned', async () => {
  api.deleteManagedRole.mockRejectedValue(
    new Error('Vai trò đang được gán cho người dùng.'),
  )
  render(<AdminAccess renderUsers={() => null} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Xoá' }))
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xoá' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('đang được gán')
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})

it('opens the user assignment tab using the existing paginated users screen', async () => {
  render(
    <AdminAccess renderUsers={() => <p>Danh sách phân quyền người dùng</p>} />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Phân quyền người dùng' }))
  expect(
    screen.getByText('Danh sách phân quyền người dùng'),
  ).toBeInTheDocument()
})

it('shows unavailable system permissions but never includes them in select-all or save', async () => {
  api.listManagedPermissions.mockResolvedValue({
    result: [
      ...permissions,
      {
        code: 'REPORT_VIEW',
        name: 'Xem báo cáo',
        group: 'Báo cáo',
        description: 'Chưa có chức năng',
        available: false,
      },
    ],
  })
  api.configureManagedRole.mockImplementation((id, selected) =>
    Promise.resolve({ result: { ...role, permissions: selected } }),
  )
  render(<AdminAccess renderUsers={() => null} />)
  fireEvent.click(
    await screen.findByRole('button', { name: 'Điều chỉnh quyền' }),
  )
  expect(
    await screen.findByRole('checkbox', { name: /Xem báo cáo/ }),
  ).toBeDisabled()
  fireEvent.click(
    screen.getByRole('button', { name: 'Chọn quyền đang hiển thị' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() =>
    expect(api.configureManagedRole).toHaveBeenCalledWith(
      'r1',
      expect.not.arrayContaining(['REPORT_VIEW']),
    ),
  )
})

it('restricts role creation and configuration for a read-only role viewer', async () => {
  render(
    <AdminAccess
      currentUser={{ roles: [], permissions: ['ACCESS_ROLE_VIEW'] }}
      renderUsers={() => null}
    />,
  )
  expect(screen.getByRole('button', { name: 'Tạo vai trò' })).toBeDisabled()
  fireEvent.click(await screen.findByRole('button', { name: 'Xem quyền' }))
  expect(
    (await screen.findAllByRole('checkbox')).every((input) => input.disabled),
  ).toBe(true)
})

it('hides role descriptions, role/permission codes, and bottom info notice', async () => {
  render(<AdminAccess renderUsers={() => null} />)
  expect(await screen.findByText('Trợ giảng')).toBeInTheDocument()
  expect(screen.queryByText('Hỗ trợ')).not.toBeInTheDocument()
  expect(screen.queryByText('ASSISTANT')).not.toBeInTheDocument()
  expect(screen.queryByText(/Thay đổi quyền và trạng thái vai trò có hiệu lực/)).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Điều chỉnh quyền' }))
  expect(await screen.findByText('Xem người dùng')).toBeInTheDocument()
  expect(screen.queryByText('USER_VIEW')).not.toBeInTheDocument()
  expect(screen.queryByText('CATALOG_VIEW')).not.toBeInTheDocument()
  expect(screen.queryByText('ASSISTANT')).not.toBeInTheDocument()
})

it('filters role cards by active status and confirms unsaved leave in a modal', async () => {
  api.listManagedRoles.mockResolvedValue({
    result: {
      items: [
        role,
        { ...role, id: 'r2', code: 'ARCHIVED_MOD', displayName: 'Cựu kiểm duyệt', active: false },
      ],
      totalElements: 2,
    },
  })
  render(<AdminAccess renderUsers={() => null} />)
  expect(await screen.findByText('Trợ giảng')).toBeInTheDocument()
  expect(screen.getByText('Cựu kiểm duyệt')).toBeInTheDocument()

  fireEvent.change(screen.getByLabelText('Trạng thái vai trò'), { target: { value: 'inactive' } })
  expect(await screen.findByText('Cựu kiểm duyệt')).toBeInTheDocument()
  expect(screen.queryByText('Trợ giảng')).not.toBeInTheDocument()

  fireEvent.change(screen.getByLabelText('Trạng thái vai trò'), { target: { value: 'all' } })
  fireEvent.click((await screen.findAllByRole('button', { name: 'Điều chỉnh quyền' }))[0])
  fireEvent.click(await screen.findByRole('checkbox', { name: /Xem người dùng/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Danh sách vai trò' }))
  expect(await screen.findByRole('dialog', { name: 'Rời khỏi cấu hình quyền?' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ thay đổi' }))
  expect(await screen.findByText('Trợ giảng')).toBeInTheDocument()
})

it('displays backend activeCount when provided for multi-page accuracy', async () => {
  api.listManagedRoles.mockResolvedValue({
    result: { items: [role], totalElements: 12, activeCount: 9, allCount: 12 },
  })
  render(<AdminAccess renderUsers={() => null} />)
  expect(await screen.findByText('Trợ giảng')).toBeInTheDocument()
  expect(screen.getByText('9')).toBeInTheDocument()
  expect(screen.getByText('12')).toBeInTheDocument()
})

it('queries backend with active filter and enables user tab for USER_BAN', async () => {
  render(
    <AdminAccess
      currentUser={{ roles: [], permissions: ['ACCESS_ROLE_VIEW', 'USER_BAN'] }}
      renderUsers={() => <p>Tab người dùng</p>}
    />,
  )
  expect(await screen.findByText('Trợ giảng')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Phân quyền người dùng' })).not.toBeDisabled()

  fireEvent.change(screen.getByLabelText('Trạng thái vai trò'), { target: { value: 'inactive' } })
  await waitFor(() =>
    expect(api.listManagedRoles).toHaveBeenCalledWith('', 0, false),
  )
})

it('locks out-of-scope permissions for non-ADMIN delegate and exposes removable legacy grants', async () => {
  api.getManagedRole.mockResolvedValue({
    result: { ...role, permissions: ['USER_VIEW', 'APPROVE_DOCUMENT'] },
  })
  api.configureManagedRole.mockImplementation((id, selected) =>
    Promise.resolve({ result: { ...role, permissions: selected } }),
  )
  render(
    <AdminAccess
      currentUser={{ roles: [], permissions: ['PERMISSION_MANAGE', 'USER_VIEW', 'APPROVE_DOCUMENT'] }}
      renderUsers={() => null}
    />,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Điều chỉnh quyền' }))
  expect(await screen.findByRole('checkbox', { name: /Xem người dùng/ })).not.toBeDisabled()
  expect(screen.getByRole('checkbox', { name: /Khoá tài khoản/ })).toBeDisabled()
  const legacyCheckbox = screen.getByRole('checkbox', { name: /Kiểm duyệt tài liệu \(quyền gộp cũ\)/ })
  expect(legacyCheckbox).toBeChecked()
  fireEvent.click(legacyCheckbox)
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() =>
    expect(api.configureManagedRole).toHaveBeenCalledWith('r1', ['USER_VIEW']),
  )
})

it('syncs role config with URL route props so browser back returns to the role list', async () => {
  const onSelectRole = vi.fn()
  const { rerender } = render(
    <AdminAccess
      selectedRoleId={null}
      onSelectRole={onSelectRole}
      renderUsers={() => null}
    />,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Điều chỉnh quyền' }))
  expect(onSelectRole).toHaveBeenCalledWith('r1')

  rerender(
    <AdminAccess
      selectedRoleId="r1"
      onSelectRole={onSelectRole}
      renderUsers={() => null}
    />,
  )
  expect(await screen.findByRole('heading', { name: /Cấu hình quyền: Trợ giảng/ })).toBeInTheDocument()

  // Simulate browser Back returning to /admin/access (selectedRoleId becomes null)
  rerender(
    <AdminAccess
      selectedRoleId={null}
      onSelectRole={onSelectRole}
      renderUsers={() => null}
    />,
  )
  expect(await screen.findByRole('button', { name: 'Điều chỉnh quyền' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: /Cấu hình quyền:/ })).not.toBeInTheDocument()
})
