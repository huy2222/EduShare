import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import MessagesPage from './MessagesPage'
import * as chatApi from '../services/chatApi'
import * as libraryApi from '../services/libraryApi'
import * as quizApi from '../services/quizApi'
import * as socialApi from '../services/socialApi'

const mockRefreshSummary = vi.fn()
let chatEventListeners = []

vi.mock('../components/ChatProvider', () => ({
  useChat: () => ({
    unreadInboxCount: 1,
    pendingRequestCount: 1,
    totalUnread: 2,
    refreshSummary: mockRefreshSummary,
    subscribeChatEvent: vi.fn((fn) => {
      chatEventListeners.push(fn)
      return () => {
        chatEventListeners = chatEventListeners.filter((item) => item !== fn)
      }
    }),
  }),
}))

vi.mock('../services/chatApi', async () => {
  const actual = await vi.importActual('../services/chatApi')
  return {
    ...actual,
    getConversations: vi.fn(),
    getConversationMessages: vi.fn(),
    sendChatMessage: vi.fn(),
    sendChatImage: vi.fn(),
    markConversationRead: vi.fn(),
    acceptMessageRequest: vi.fn(),
    deleteConversation: vi.fn(),
    recallChatMessage: vi.fn(),
    openConversation: vi.fn(),
  }
})

vi.mock('../services/libraryApi', () => ({
  getPublishedDocuments: vi.fn(),
}))

vi.mock('../services/quizApi', () => ({
  getQuizzes: vi.fn(),
}))

vi.mock('../services/socialApi', () => ({
  searchSocialUsers: vi.fn(),
  sendFriendRequest: vi.fn(),
  blockUser: vi.fn(),
  unblockUser: vi.fn(),
}))

const INBOX_CONVS = [
  {
    id: 'conv-1',
    peer: {
      userId: 'u-bao',
      fullName: 'Trần Quốc Bảo',
      avatarUrl: null,
      facultyName: 'CNTT',
      majorName: 'Kỹ thuật phần mềm',
      relationshipStatus: 'FRIENDS',
    },
    requestStatus: 'ACCEPTED',
    peerRequestStatus: 'ACCEPTED',
    unreadCount: 1,
    lastMessagePreview: 'Gửi bạn đề cương nhé',
    lastMessageAt: '2026-12-13T10:00:00',
    peerLastReadAt: '2026-12-13T09:50:00',
    canSend: true,
    blockedByMe: false,
    blockedByPeer: false,
  },
]

const REQUEST_CONVS = [
  {
    id: 'conv-req-1',
    peer: {
      userId: 'u-vy',
      fullName: 'Lê Thảo Vy',
      avatarUrl: null,
      facultyName: 'CNTT',
      majorName: 'Hệ thống thông tin',
      relationshipStatus: 'NONE',
    },
    requestStatus: 'PENDING',
    peerRequestStatus: 'ACCEPTED',
    unreadCount: 1,
    lastMessagePreview: 'Chào bạn, cho mình hỏi tài liệu môn Java',
    lastMessageAt: '2026-12-13T11:00:00',
    canSend: false,
    cannotSendReason: 'Hãy chấp nhận tin nhắn chờ để trả lời.',
    blockedByMe: false,
    blockedByPeer: false,
  },
]

const CONV1_MESSAGES = [
  {
    id: 'm-2',
    conversationId: 'conv-1',
    senderId: 'u-bao',
    senderName: 'Trần Quốc Bảo',
    messageType: 'QUIZ_SHARE',
    content: 'Làm thử quiz này nhé',
    sharedQuiz: {
      id: '11111111-1111-1111-1111-111111111111',
      title: 'Quiz Lập trình Java',
      subjectCode: 'IT101',
      questionCount: 10,
      difficulty: 'BASIC',
      available: true,
    },
    recalled: false,
    mine: false,
    createdAt: '2026-12-13T10:00:00',
  },
  {
    id: 'm-1',
    conversationId: 'conv-1',
    senderId: 'me-1',
    senderName: 'Nguyễn Minh Thiện',
    messageType: 'DOCUMENT_SHARE',
    content: 'Đây là slide tuần 3',
    sharedDocument: {
      id: '22222222-2222-2222-2222-222222222222',
      title: 'Slide OOP Java',
      subjectCode: 'IT101',
      fileType: 'PDF',
      fileSize: 2048,
      available: true,
    },
    recalled: false,
    mine: true,
    createdAt: '2026-12-13T09:45:00',
  },
]

describe('MessagesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    chatEventListeners = []
    chatApi.getConversations.mockImplementation(({ box }) =>
      Promise.resolve({ result: { items: box === 'requests' ? REQUEST_CONVS : INBOX_CONVS } }),
    )
    chatApi.getConversationMessages.mockImplementation((convId) =>
      Promise.resolve({
        result: {
          items: convId === 'conv-1' ? CONV1_MESSAGES : [
            {
              id: 'm-req-1',
              conversationId: 'conv-req-1',
              senderId: 'u-vy',
              senderName: 'Lê Thảo Vy',
              messageType: 'TEXT',
              content: 'Chào bạn, cho mình hỏi tài liệu môn Java',
              recalled: false,
              mine: false,
              createdAt: '2026-12-13T11:00:00',
            },
          ],
          hasNext: false,
        },
      }),
    )
    let sentCounter = 0
    chatApi.sendChatMessage.mockImplementation((convId, payload) => {
      sentCounter += 1
      return Promise.resolve({
        result: {
          id: `m-new-${sentCounter}`,
          conversationId: convId,
          senderId: 'me-1',
          senderName: 'Nguyễn Minh Thiện',
          messageType: payload?.sharedDocumentId ? 'DOCUMENT_SHARE' : 'TEXT',
          content: payload?.content || null,
          recalled: false,
          mine: true,
          createdAt: '2026-12-13T10:05:00',
        },
      })
    })
    chatApi.acceptMessageRequest.mockResolvedValue({
      result: { ...REQUEST_CONVS[0], requestStatus: 'ACCEPTED', canSend: true, unreadCount: 0 },
    })
    libraryApi.getPublishedDocuments.mockResolvedValue({
      result: {
        items: [
          {
            id: '33333333-3333-3333-3333-333333333333',
            title: 'Đề thi cuối kỳ CSDL',
            subjectCode: 'IT202',
            subjectName: 'Cơ sở dữ liệu',
            fileType: 'PDF',
          },
        ],
      },
    })
    quizApi.getQuizzes.mockResolvedValue({ result: { items: [] } })
    socialApi.searchSocialUsers.mockResolvedValue({ result: { items: [] } })
  })

  function renderPage(initialEntry = '/messages') {
    return render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/messages"
            element={
              <MessagesPage
                authenticated
                currentUser={{ id: 'me-1', fullName: 'Nguyễn Minh Thiện' }}
                onLogout={vi.fn()}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('shows inbox conversations, renders shared Document and Quiz cards, and sends text + pasted link + picked document', async () => {
    renderPage('/messages?c=conv-1')

    expect(screen.getByRole('heading', { name: 'Đoạn chat' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Tất cả' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Chưa đọc' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Trần Quốc Bảo/ })).toBeInTheDocument()
    expect(await screen.findByText('Slide OOP Java')).toBeInTheDocument()
    expect(screen.getByText('Quiz Lập trình Java')).toBeInTheDocument()
    expect(screen.getByText('Đã xem')).toBeInTheDocument()

    const docLink = screen.getByRole('link', { name: /Slide OOP Java/ })
    expect(docLink).toHaveAttribute('href', '/documents/22222222-2222-2222-2222-222222222222')

    const quizLink = screen.getByRole('link', { name: /Quiz Lập trình Java/ })
    expect(quizLink).toHaveAttribute('href', '/quizzes/11111111-1111-1111-1111-111111111111')

    const input = screen.getByPlaceholderText('Aa')
    fireEvent.change(input, {
      target: { value: 'Xem https://edushare.vn/documents/44444444-4444-4444-4444-444444444444 nha' },
    })
    expect(screen.getByText(/Đã nhận diện liên kết Tài liệu/)).toBeInTheDocument()

    fireEvent.change(input, { target: { value: 'Cảm ơn Bảo nhiều!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))

    await waitFor(() =>
      expect(chatApi.sendChatMessage).toHaveBeenCalledWith('conv-1', {
        content: 'Cảm ơn Bảo nhiều!',
        sharedDocumentId: null,
        sharedQuizId: null,
      }),
    )

    // Open share picker modal and attach a published document
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ tài liệu hoặc Quiz' }))
    expect(await screen.findByText('Đề thi cuối kỳ CSDL')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Đề thi cuối kỳ CSDL'))

    expect(screen.getByText('Đề thi cuối kỳ CSDL')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))

    await waitFor(() =>
      expect(chatApi.sendChatMessage).toHaveBeenCalledWith('conv-1', {
        content: null,
        sharedDocumentId: '33333333-3333-3333-3333-333333333333',
        sharedQuizId: null,
      }),
    )
  })

  it('shows empty Messenger prompt initially, switches to Tin nhắn chờ tab, and lets user accept message request', async () => {
    renderPage()

    expect(await screen.findByText('Chưa chọn đoạn chat nào')).toBeInTheDocument()

    const requestsTab = await screen.findByRole('tab', { name: /Tin nhắn chờ/ })
    fireEvent.click(requestsTab)

    const vyRow = await screen.findByText('Lê Thảo Vy')
    fireEvent.click(vyRow)

    expect(await screen.findByText('Chào bạn, cho mình hỏi tài liệu môn Java')).toBeInTheDocument()
    expect(screen.getByText(/muốn nhắn tin cho bạn/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận' }))
    await waitFor(() => expect(chatApi.acceptMessageRequest).toHaveBeenCalledWith('conv-req-1'))
  })

  it('deduplicates WebSocket + HTTP sent message and supports 2-option own recall + peer remove for self', async () => {
    chatApi.recallChatMessage.mockImplementation((id, scope) =>
      Promise.resolve({
        result: {
          id,
          conversationId: 'conv-1',
          senderId: scope === 'EVERYONE' ? 'me-1' : 'u-bao',
          senderName: scope === 'EVERYONE' ? 'Nguyễn Minh Thiện' : 'Trần Quốc Bảo',
          messageType: 'TEXT',
          content: null,
          recalled: scope === 'EVERYONE',
          mine: scope === 'EVERYONE',
          createdAt: '2026-12-13T10:00:00',
        },
      }),
    )

    renderPage('/messages?c=conv-1')
    expect(await screen.findByText('Slide OOP Java')).toBeInTheDocument()

    // Send a message and also simulate WebSocket delivering the same message ID -> only 1 bubble renders
    const input = screen.getByPlaceholderText('Aa')
    fireEvent.change(input, { target: { value: 'alo cu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))

    await waitFor(() => expect(chatApi.sendChatMessage).toHaveBeenCalledTimes(1))
    chatEventListeners.forEach((cb) =>
      cb({
        type: 'MESSAGE_CREATED',
        conversationId: 'conv-1',
        message: {
          id: 'm-new-1',
          conversationId: 'conv-1',
          senderId: 'me-1',
          senderName: 'Nguyễn Minh Thiện',
          messageType: 'TEXT',
          content: 'alo cu',
          recalled: false,
          mine: true,
          createdAt: '2026-12-13T10:05:00',
        },
      }),
    )
    expect(screen.getAllByText('alo cu')).toHaveLength(1)

    // Own message recall opens Facebook-style 2 options: Thu hồi với mọi người & Thu hồi với bạn
    const ownRecallBtns = screen.getAllByRole('button', { name: 'Thu hồi hoặc gỡ tin nhắn' })
    fireEvent.click(ownRecallBtns[0])

    const recallDialog = await screen.findByRole('dialog', { name: 'Bạn muốn thu hồi tin nhắn này ở phía ai?' })
    expect(within(recallDialog).getByText('Thu hồi với mọi người')).toBeInTheDocument()
    expect(within(recallDialog).getByText('Thu hồi với bạn')).toBeInTheDocument()

    fireEvent.click(within(recallDialog).getByRole('button', { name: 'Gỡ' }))
    await waitFor(() => expect(chatApi.recallChatMessage).toHaveBeenCalledWith('m-1', 'EVERYONE'))

    // Peer message has Gỡ button that removes for self only (second one after recalled m-1)
    const peerRemoveBtns = await screen.findAllByRole('button', { name: 'Gỡ tin nhắn ở phía bạn' })
    expect(peerRemoveBtns.length).toBeGreaterThanOrEqual(2)
    fireEvent.click(peerRemoveBtns[1])

    const selfDialog = await screen.findByRole('dialog', { name: 'Gỡ ở phía bạn?' })
    fireEvent.click(within(selfDialog).getByRole('button', { name: 'Gỡ' }))
    await waitFor(() => expect(chatApi.recallChatMessage).toHaveBeenCalledWith('m-2', 'SELF'))
    await waitFor(() => expect(screen.queryByText('Làm thử quiz này nhé')).not.toBeInTheDocument())
  })
})
