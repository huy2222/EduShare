import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import FeedPage from './FeedPage'
import * as postApi from '../services/postApi'
import * as socialApi from '../services/socialApi'
import * as academicApi from '../services/academicApi'

vi.mock('../services/postApi', () => ({
  getFeedPosts: vi.fn(),
  getMyFeedPosts: vi.fn(),
  getSavedFeedPosts: vi.fn(),
  getPublicPost: vi.fn(),
  getMyPosts: vi.fn(),
  getMyPostDetail: vi.fn(),
  updateMyPost: vi.fn(),
  submitMyPostForReview: vi.fn(),
  deleteMyPost: vi.fn(),
  uploadPostImage: vi.fn(),
  getPostLikes: vi.fn(),
  setPostLike: vi.fn(),
  setPostSave: vi.fn(),
  sharePost: vi.fn(),
}))
vi.mock('../services/socialApi', () => ({
  getFriendSummary: vi.fn(),
  getFriends: vi.fn(),
  getIncomingFriendRequests: vi.fn(),
  getOutgoingFriendRequests: vi.fn(),
  getBlockedUsers: vi.fn(),
  searchSocialUsers: vi.fn(),
  getFriendSuggestions: vi.fn(),
}))
vi.mock('../services/academicApi', () => ({ getAcademicCatalog: vi.fn() }))

describe('FeedPage inline workspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    academicApi.getAcademicCatalog.mockResolvedValue({ result: [] })
    socialApi.getFriendSummary.mockResolvedValue({
      result: { friendCount: 0, incomingRequestCount: 0, outgoingRequestCount: 0, blockedCount: 0 },
    })
    socialApi.getFriends.mockResolvedValue({
      result: { items: [], totalElements: 0, hasNext: false },
    })
    postApi.getMyPosts.mockResolvedValue({
      result: {
        items: [{
          id: 'mp-1',
          content: 'Bài viết quản lý inline',
          visibility: 'PUBLIC',
          postStatus: 'PUBLISHED',
          versionStatus: 'APPROVED',
          createdAt: new Date().toISOString(),
          imageCount: 0,
          documentCount: 0,
          reactions: 2,
          comments: 1,
        }],
      },
    })
  })

  it('removes Bạn bè from header nav and renders FriendsPanel inline on ?view=people', async () => {
    render(
      <MemoryRouter initialEntries={['/feed?view=people']}>
        <FeedPage authenticated currentUser={{ id: 'me-1', fullName: 'Nguyễn Minh Thiện' }} />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: /Bạn bè & Kết nối/ })).toBeInTheDocument()
    const mainNav = screen.getByRole('navigation', { name: 'Điều hướng chính' })
    expect(mainNav.querySelector('a[href="/friends"]')).toBeNull()
    expect(screen.getByLabelText('Điều hướng bảng tin')).toBeInTheDocument()
  })

  it('renders MyPostsPanel inline on ?view=manage-posts without Xem chi tiết link', async () => {
    render(
      <MemoryRouter initialEntries={['/feed?view=manage-posts']}>
        <FeedPage authenticated currentUser={{ id: 'me-1', fullName: 'Nguyễn Minh Thiện' }} />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Quản lý bài viết' })).toBeInTheDocument()
    expect(await screen.findByText('Bài viết quản lý inline')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Xem chi tiết' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Điều hướng bảng tin')).toBeInTheDocument()
  })
})
