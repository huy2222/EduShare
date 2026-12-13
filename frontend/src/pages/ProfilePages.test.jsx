import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EditProfilePage, ProfilePage } from './ProfilePages'
import { getAcademicCatalog } from '../services/academicApi'
import { deleteMyCover, getMyProfile, updateMyProfile, uploadMyAvatar, uploadMyCover } from '../services/profileApi'

vi.mock('../services/academicApi', () => ({ getAcademicCatalog: vi.fn() }))
vi.mock('../services/profileApi', () => ({
  getMyProfile: vi.fn(),
  updateMyProfile: vi.fn(),
  uploadMyAvatar: vi.fn(),
  uploadMyCover: vi.fn(),
  deleteMyCover: vi.fn(),
}))
vi.mock('../services/socialApi', () => ({
  getPublicUserProfile: vi.fn().mockResolvedValue({
    result: { stats: { postCount: 1, documentCount: 2, quizCount: 1, friendCount: 3 }, followedSubjects: [] },
  }),
  getUserPublicPosts: vi.fn().mockResolvedValue({ result: { items: [] } }),
  getUserPublicDocuments: vi.fn().mockResolvedValue({ result: { items: [] } }),
  getUserPublicQuizzes: vi.fn().mockResolvedValue({ result: { items: [] } }),
  getUserPublicFriends: vi.fn().mockResolvedValue({ result: { items: [] } }),
}))

const profile = {
  id: 'profile-1',
  fullName: 'Nguyễn Văn A',
  email: 'student@example.com',
  phone: '0912345678',
  bio: 'Yêu thích chia sẻ tài liệu học tập.',
  avatarUrl: '/api/users/me/profile/avatar?v=1',
  facultyId: 'faculty-1',
  facultyName: 'Công nghệ Thông tin',
  majorId: 'major-1',
  majorName: 'Kỹ thuật Phần mềm',
  createdAt: '2024-09-01T08:00:00',
}

const catalog = [{
  id: 'faculty-1',
  name: 'Công nghệ Thông tin',
  majors: [
    { id: 'major-1', name: 'Kỹ thuật Phần mềm' },
    { id: 'major-2', name: 'Khoa học Máy tính' },
  ],
}]

function renderProfileRoute(initialEntry) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/profile" element={<ProfilePage authenticated />} />
        <Route path="/profile/edit" element={<EditProfilePage authenticated />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('personal profile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getMyProfile.mockResolvedValue({ result: profile })
    getAcademicCatalog.mockResolvedValue({ result: catalog })
    updateMyProfile.mockResolvedValue({ result: profile })
    uploadMyAvatar.mockResolvedValue({ result: profile })
    uploadMyCover.mockResolvedValue({ result: { ...profile, coverUrl: '/api/users/me/profile/cover?v=1' } })
    deleteMyCover.mockResolvedValue({ result: { ...profile, coverUrl: '' } })
  })

  it('loads profile information from the backend', async () => {
    renderProfileRoute('/profile')

    expect(await screen.findByRole('heading', { name: 'Nguyễn Văn A' })).toBeInTheDocument()
    expect(screen.getByText('Công nghệ Thông tin')).toBeInTheDocument()
    expect(screen.getByText('Kỹ thuật Phần mềm')).toBeInTheDocument()
    const avatarImages = screen.getAllByRole('img', { name: 'Ảnh đại diện của Nguyễn Văn A' })
    expect(avatarImages[0]).toHaveAttribute('src', profile.avatarUrl)
    expect(screen.getByRole('button', { name: /Thêm ảnh bìa/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Chỉnh sửa trang cá nhân/ })).toHaveAttribute('href', '/profile/edit')
    expect(screen.queryByText(/Liên kết học thuật/)).not.toBeInTheDocument()
  })

  it('supports uploading cover photo directly from the Facebook-style header and switching tabs', async () => {
    renderProfileRoute('/profile')

    await screen.findByRole('heading', { name: 'Nguyễn Văn A' })
    const coverFile = new File(['cover'], 'cover.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Chọn ảnh bìa'), { target: { files: [coverFile] } })
    await waitFor(() => expect(uploadMyCover).toHaveBeenCalledWith(coverFile))
    expect(await screen.findByRole('button', { name: 'Xóa ảnh bìa' })).toBeInTheDocument()

    const tabs = within(screen.getByRole('tablist', { name: 'Nội dung trang cá nhân' }))
    fireEvent.click(tabs.getByRole('tab', { name: 'Giới thiệu' }))
    expect(await screen.findByRole('heading', { name: 'Thông tin chi tiết' })).toBeInTheDocument()
  })

  it('loads the edit form and saves all editable fields', async () => {
    renderProfileRoute('/profile/edit')

    const fullName = await screen.findByLabelText('Họ và tên hiển thị')
    expect(screen.queryByText('Không gian cá nhân')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Quay lại trang cá nhân/ })).toHaveAttribute('href', '/profile')
    fireEvent.change(fullName, { target: { value: 'Nguyễn Văn B' } })
    fireEvent.change(screen.getByLabelText('Chuyên ngành đào tạo'), { target: { value: 'major-2' } })
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/ }))

    await waitFor(() => expect(updateMyProfile).toHaveBeenCalledWith(expect.objectContaining({
      fullName: 'Nguyễn Văn B',
      facultyId: 'faculty-1',
      majorId: 'major-2',
    })))
    expect(uploadMyAvatar).not.toHaveBeenCalled()
    expect(await screen.findByText('Thông tin cá nhân đã được cập nhật.')).toBeInTheDocument()
  })

  it('uploads a newly selected avatar when the form is saved', async () => {
    renderProfileRoute('/profile/edit')

    await screen.findByDisplayValue('Nguyễn Văn A')
    const file = new File(['avatar'], 'avatar.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Chọn ảnh mới'), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/ }))

    await waitFor(() => expect(uploadMyAvatar).toHaveBeenCalledWith(file))
  })

  it('returns to the profile without submitting when cancelled', async () => {
    renderProfileRoute('/profile/edit')

    await screen.findByDisplayValue('Nguyễn Văn A')
    fireEvent.click(screen.getByRole('button', { name: 'Hủy bỏ' }))

    expect(await screen.findByRole('heading', { name: 'Nguyễn Văn A' })).toBeInTheDocument()
    expect(updateMyProfile).not.toHaveBeenCalled()
  })
})
