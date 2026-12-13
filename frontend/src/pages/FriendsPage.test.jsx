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
})
