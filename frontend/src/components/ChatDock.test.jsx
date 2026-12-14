import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import ChatDock from './ChatDock'
import ChatHeaderButton from './ChatHeaderButton'
import { ChatProvider } from './ChatProvider'
import * as chatApi from '../services/chatApi'
import * as libraryApi from '../services/libraryApi'
import * as quizApi from '../services/quizApi'
import * as socialApi from '../services/socialApi'

vi.mock('../services/chatApi', async () => {
  const actual = await vi.importActual('../services/chatApi')
  return {
    ...actual,
    createChatSocket: vi.fn(() => null),
    getChatSummary: vi.fn(),
    getConversations: vi.fn(),
    getConversationMessages: vi.fn(),
    sendChatMessage: vi.fn(),
    recallChatMessage: vi.fn(),
  }
})

vi.mock('../services/libraryApi', () => ({ getPublishedDocuments: vi.fn() }))
vi.mock('../services/quizApi', () => ({ getQuizzes: vi.fn() }))
vi.mock('../services/socialApi', () => ({
  searchSocialUsers: vi.fn(),
  blockUser: vi.fn(),
  unblockUser: vi.fn(),
}))

const CONV_1 = {
  id: 'conv-1',
  peer: {
    userId: 'u-bao',
    fullName: 'Trần Quốc Bảo',
    avatarUrl: null,
    relationshipStatus: 'FRIENDS',
  },
  requestStatus: 'ACCEPTED',
  peerRequestStatus: 'ACCEPTED',
  unreadCount: 1,
  lastMessagePreview: 'Gửi bạn đề cương Java nhé',
  lastMessageSenderId: 'u-bao',
  lastMessageAt: '2026-12-13T10:00:00',
  canSend: true,
  blockedByMe: false,
  blockedByPeer: false,
}

describe('Facebook-style ChatHeaderButton popover and ChatDock', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 })
    chatApi.getChatSummary.mockResolvedValue({
      result: { unreadInboxCount: 1, pendingRequestCount: 1 },
    })
    chatApi.getConversations.mockResolvedValue({ result: { items: [CONV_1] } })
    chatApi.getConversationMessages.mockResolvedValue({
      result: {
        items: [
          {
            id: 'm-1',
            conversationId: 'conv-1',
            senderId: 'u-bao',
            senderName: 'Trần Quốc Bảo',
            messageType: 'TEXT',
            content: 'Gửi bạn đề cương Java nhé',
            recalled: false,
            mine: false,
            createdAt: '2026-12-13T10:00:00',
          },
        ],
        hasNext: false,
      },
    })
    chatApi.sendChatMessage.mockResolvedValue({
      result: {
        id: 'm-2',
        conversationId: 'conv-1',
        senderId: 'me-1',
        senderName: 'Hoàng Thiện',
        messageType: 'TEXT',
        content: 'Ok luôn Bảo!',
        recalled: false,
        mine: true,
        createdAt: '2026-12-13T10:02:00',
      },
    })
    libraryApi.getPublishedDocuments.mockResolvedValue({ result: { items: [] } })
    quizApi.getQuizzes.mockResolvedValue({ result: { items: [] } })
    socialApi.searchSocialUsers.mockResolvedValue({ result: { items: [] } })
  })

  it('opens Messenger header dropdown, opens floating chat window, sends a message, minimizes to chat head, and closes', async () => {
    render(
      <MemoryRouter initialEntries={['/feed']}>
        <ChatProvider authenticated>
          <ChatHeaderButton currentUser={{ id: 'me-1', fullName: 'Hoàng Thiện' }} />
          <ChatDock authenticated />
        </ChatProvider>
      </MemoryRouter>,
    )

    const trigger = await screen.findByRole('button', { name: 'Tin nhắn, 2 chưa đọc' })
    fireEvent.click(trigger)

    expect(await screen.findByRole('dialog', { name: 'Đoạn chat' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Tất cả' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Chưa đọc' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Tin nhắn chờ/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Xem tất cả trong Tin nhắn' })).toHaveAttribute('href', '/messages')

    const row = await screen.findByText('Trần Quốc Bảo')
    fireEvent.click(row)

    // Popover closes and floating mini chat window opens
    expect(screen.queryByRole('dialog', { name: 'Đoạn chat' })).not.toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Đoạn chat với Trần Quốc Bảo' })).toBeInTheDocument()
    expect(await screen.findByText('Gửi bạn đề cương Java nhé')).toBeInTheDocument()

    // Send a quick reply from mini dock
    const input = screen.getByPlaceholderText('Tin nhắn')
    fireEvent.change(input, { target: { value: 'Ok luôn Bảo!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))

    await waitFor(() =>
      expect(chatApi.sendChatMessage).toHaveBeenCalledWith('conv-1', {
        content: 'Ok luôn Bảo!',
        sharedDocumentId: null,
        sharedQuizId: null,
      }),
    )

    // Minimize into a chat head bubble and expand back
    fireEvent.click(screen.getByRole('button', { name: 'Thu nhỏ đoạn chat với Trần Quốc Bảo' }))
    expect(screen.queryByRole('region', { name: 'Đoạn chat với Trần Quốc Bảo' })).not.toBeInTheDocument()

    const headBtn = screen.getByRole('button', { name: 'Mở đoạn chat với Trần Quốc Bảo' })
    fireEvent.click(headBtn)
    expect(await screen.findByRole('region', { name: 'Đoạn chat với Trần Quốc Bảo' })).toBeInTheDocument()

    // Close window
    fireEvent.click(screen.getByRole('button', { name: 'Đóng đoạn chat với Trần Quốc Bảo' }))
    expect(screen.queryByRole('region', { name: 'Đoạn chat với Trần Quốc Bảo' })).not.toBeInTheDocument()
  })

  it('allows removing peer message for self and recalling own message in ChatDock', async () => {
    chatApi.recallChatMessage.mockResolvedValue({ result: { id: 'm-1' } })

    render(
      <MemoryRouter initialEntries={['/feed']}>
        <ChatProvider authenticated>
          <ChatHeaderButton currentUser={{ id: 'me-1', fullName: 'Hoàng Thiện' }} />
          <ChatDock authenticated />
        </ChatProvider>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Tin nhắn, 2 chưa đọc' }))
    fireEvent.click(await screen.findByText('Trần Quốc Bảo'))
    expect(await screen.findByText('Gửi bạn đề cương Java nhé')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ tin nhắn ở phía bạn' }))
    const selfDialog = await screen.findByRole('dialog', { name: 'Gỡ ở phía bạn?' })
    fireEvent.click(within(selfDialog).getByRole('button', { name: 'Gỡ' }))

    await waitFor(() => expect(chatApi.recallChatMessage).toHaveBeenCalledWith('m-1', 'SELF'))
    await waitFor(() => expect(screen.queryByText('Gửi bạn đề cương Java nhé')).not.toBeInTheDocument())
  })
})
