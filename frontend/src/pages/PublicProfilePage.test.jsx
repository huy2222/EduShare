import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import PublicProfilePage from './PublicProfilePage'
import * as socialApi from '../services/socialApi'

vi.mock('../services/socialApi', () => ({
  getPublicUserProfile: vi.fn(),
  getUserPublicPosts: vi.fn(),
  getUserPublicDocuments: vi.fn(),
  getUserPublicQuizzes: vi.fn(),
  getUserPublicFriends: vi.fn(),
  sendFriendRequest: vi.fn(),
  acceptFriendRequest: vi.fn(),
  rejectFriendRequest: vi.fn(),
  cancelFriendRequest: vi.fn(),
  unfriendUser: vi.fn(),
  blockUser: vi.fn(),
  unblockUser: vi.fn(),
}))

function renderProfile(userId, authenticated = false) {
  return render(
    <MemoryRouter initialEntries={[`/users/${userId}`]}>
      <Routes>
        <Route
          path="/users/:userId"
          element={<PublicProfilePage authenticated={authenticated} currentUser={{ id: 'viewer-1', fullName: 'Người xem' }} />}
        />
      </Routes>
    </MemoryRouter>,
  )
}

const sampleProfile = {
  userId: 'user-2',
  fullName: 'Trần Minh Trí',
  avatarUrl: '',
  coverUrl: '',
  bio: 'Thích chia sẻ ghi chú Java OOP.',
  cohort: 'K22',
  facultyName: 'Công nghệ thông tin',
  majorName: 'Kỹ thuật phần mềm',
  email: null,
  phone: null,
  messagePermission: 'EVERYONE',
  canMessage: true,
  relationshipStatus: 'NONE',
  joinedAt: '2024-10-01T08:00:00',
  stats: { postCount: 1, documentCount: 1, quizCount: 0, friendCount: 3, mutualFriendCount: 1 },
  followedSubjects: [{ id: 'sub-1', code: 'INT1402', name: 'Lập trình Java OOP' }],
}

describe('public profile page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    socialApi.getPublicUserProfile.mockResolvedValue({ result: sampleProfile })
    socialApi.getUserPublicPosts.mockResolvedValue({
      result: {
        items: [{
          id: 'post-1',
          authorId: 'user-2',
          author: 'Trần Minh Trí',
          content: 'Mình vừa tổng hợp bộ ghi chú về Composition và Inheritance!',
          audience: 'Công khai sinh viên',
          visibility: 'PUBLIC',
          createdAt: '2026-12-10T09:00:00',
          reactions: 5,
          comments: 2,
          shares: 0,
          saves: 0,
          likedByMe: false,
          savedByMe: false,
          images: [],
          documents: [],
        }],
      },
    })
    socialApi.getUserPublicDocuments.mockResolvedValue({
      result: {
        items: [{
          id: 'doc-1',
          title: 'Slide Java OOP Chương 1–4',
          fileType: 'PDF',
          fileSize: 20480,
          subjectCode: 'INT1402',
          subjectName: 'Lập trình Java OOP',
          createdAt: '2026-12-09T09:00:00',
        }],
      },
    })
    socialApi.getUserPublicQuizzes.mockResolvedValue({ result: { items: [] } })
    socialApi.getUserPublicFriends.mockResolvedValue({ result: { items: [] } })
    socialApi.sendFriendRequest.mockResolvedValue({
      result: { userId: 'user-2', relationshipStatus: 'PENDING_SENT' },
    })
  })

  it('loads real public profile data, posts, documents, and mutual friends count', async () => {
    renderProfile('user-2', true)

    expect(await screen.findByRole('heading', { level: 1, name: 'Trần Minh Trí' })).toBeInTheDocument()
    expect(screen.getByText('Bài viết của Trần Minh Trí')).toBeInTheDocument()
    expect(await screen.findByText(/Composition và Inheritance/)).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.classList?.contains('public-profile-hero__stats-inline') && /1 bạn chung/.test(el.textContent || ''))).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Tài liệu' }))
    expect(await screen.findByText('Slide Java OOP Chương 1–4')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Kết bạn' }))
    await waitFor(() => expect(socialApi.sendFriendRequest).toHaveBeenCalledWith('user-2'))
    expect(await screen.findByRole('button', { name: 'Hủy lời mời' })).toBeInTheDocument()
  })

  it('shows an empty state when user has no public posts', async () => {
    socialApi.getUserPublicPosts.mockResolvedValueOnce({ result: { items: [] } })
    renderProfile('user-2', false)

    expect(await screen.findByText('Chưa có bài viết công khai')).toBeInTheDocument()
  })
})
