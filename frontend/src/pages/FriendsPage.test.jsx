import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import FriendsPage from './FriendsPage'
import * as academicApi from '../services/academicApi'
import * as socialApi from '../services/socialApi'

vi.mock('../services/academicApi', () => ({ getAcademicCatalog: vi.fn() }))
vi.mock('../services/socialApi', () => ({
  getFriendSummary: vi.fn(),
  getFriends: vi.fn(),
  getIncomingFriendRequests: vi.fn(),
  getOutgoingFriendRequests: vi.fn(),
  getBlockedUsers: vi.fn(),
  searchSocialUsers: vi.fn(),
  getFriendSuggestions: vi.fn(),
  sendFriendRequest: vi.fn(),
  acceptFriendRequest: vi.fn(),
  rejectFriendRequest: vi.fn(),
  cancelFriendRequest: vi.fn(),
  unfriendUser: vi.fn(),
  blockUser: vi.fn(),
  unblockUser: vi.fn(),
}))

describe('friends page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    academicApi.getAcademicCatalog.mockResolvedValue({ result: [] })
    socialApi.getFriendSummary.mockResolvedValue({
      result: { friendCount: 1, incomingRequestCount: 1, outgoingRequestCount: 0, blockedCount: 0 },
    })
    socialApi.getFriends.mockResolvedValue({
      result: {
        items: [{
          userId: 'u-friend',
          fullName: 'Trần Quốc Bảo',
          facultyName: 'CNTT',
          majorName: 'Kỹ thuật phần mềm',
          cohort: 'K22',
          relationshipStatus: 'FRIENDS',
          mutualFriendsCount: 2,
        }],
        totalElements: 1,
        hasNext: false,
      },
    })
    socialApi.getIncomingFriendRequests.mockResolvedValue({
      result: {
        items: [{
          userId: 'u-req',
          fullName: 'Lê Thảo Vy',
          facultyName: 'CNTT',
          majorName: 'Khoa học dữ liệu',
          relationshipStatus: 'PENDING_RECEIVED',
          mutualFriendsCount: 1,
        }],
        totalElements: 1,
        hasNext: false,
      },
    })
    socialApi.acceptFriendRequest.mockResolvedValue({
      result: { userId: 'u-req', relationshipStatus: 'FRIENDS' },
    })
  })

  it('displays friends and lets user accept incoming friend requests', async () => {
    render(
      <MemoryRouter>
        <FriendsPage authenticated currentUser={{ id: 'me-1', fullName: 'Nguyễn Minh Thiện' }} />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Trần Quốc Bảo')).toBeInTheDocument()
    expect(screen.getByText('2 bạn chung')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /Lời mời đến/ }))
    expect(await screen.findByText('Lê Thảo Vy')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận' }))
    await waitFor(() => expect(socialApi.acceptFriendRequest).toHaveBeenCalledWith('u-req'))
    expect(await screen.findByText('Đã trở thành bạn bè.')).toBeInTheDocument()
  })

  it('switches cleanly across all 5 tabs without bouncing and hides Tìm bạn mới button', async () => {
    socialApi.getOutgoingFriendRequests.mockResolvedValue({ result: { items: [], totalElements: 0, hasNext: false } })
    socialApi.searchSocialUsers.mockResolvedValue({ result: { items: [], totalElements: 0, hasNext: false } })
    socialApi.getFriendSuggestions.mockResolvedValue({ result: [] })
    socialApi.getBlockedUsers.mockResolvedValue({ result: { items: [], totalElements: 0, hasNext: false } })

    render(
      <MemoryRouter initialEntries={['/friends']}>
        <FriendsPage authenticated currentUser={{ id: 'me-1', fullName: 'Nguyễn Minh Thiện' }} />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('button', { name: 'Tìm bạn mới' })).not.toBeInTheDocument()
    const friendsTab = screen.getByRole('tab', { name: /^Bạn bè/ })
    const incomingTab = screen.getByRole('tab', { name: /Lời mời đến/ })
    const outgoingTab = screen.getByRole('tab', { name: /Đã gửi/ })
    const discoverTab = screen.getByRole('tab', { name: /Tìm bạn bè/ })
    const blockedTab = screen.getByRole('tab', { name: /Đã chặn/ })

    expect(friendsTab).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(socialApi.getFriends).toHaveBeenCalled())

    fireEvent.click(incomingTab)
    expect(incomingTab).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(socialApi.getIncomingFriendRequests).toHaveBeenCalled())

    fireEvent.click(outgoingTab)
    expect(outgoingTab).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(socialApi.getOutgoingFriendRequests).toHaveBeenCalled())

    fireEvent.click(discoverTab)
    expect(discoverTab).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(socialApi.searchSocialUsers).toHaveBeenCalled())

    fireEvent.click(blockedTab)
    expect(blockedTab).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(socialApi.getBlockedUsers).toHaveBeenCalled())

    fireEvent.click(friendsTab)
    expect(friendsTab).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('Trần Quốc Bảo')).toBeInTheDocument()
  })
})
