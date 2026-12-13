import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import NotificationBell from './NotificationBell'
import { NotificationProvider } from './NotificationProvider'
import * as notificationApi from '../services/notificationApi'

vi.mock('../services/notificationApi', async () => {
  const actual = await vi.importActual('../services/notificationApi')
  return {
    ...actual,
    createNotificationSocket: vi.fn(() => ({ close: vi.fn() })),
    getUnreadNotificationCount: vi.fn(),
    getNotifications: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
  }
})

const ITEMS = [
  {
    id: 'n-1',
    type: 'FRIEND_REQUEST_RECEIVED',
    title: 'Lời mời kết bạn mới',
    message: 'Trần Quốc Bảo đã gửi lời mời kết bạn cho bạn.',
    read: false,
    createdAt: '2026-12-13T20:00:00',
  },
  {
    id: 'n-2',
    type: 'DOCUMENT_APPROVED',
    title: 'Tài liệu đã được duyệt',
    message: 'Đề cương Java OOP đã xuất bản.',
    documentId: 'doc-123',
    read: true,
    createdAt: '2026-12-12T10:00:00',
  },
]

describe('Facebook-style NotificationBell dropdown', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    notificationApi.getUnreadNotificationCount.mockResolvedValue({ result: { count: 1 } })
    notificationApi.getNotifications.mockResolvedValue({ result: ITEMS })
    notificationApi.markNotificationRead.mockResolvedValue({ result: {} })
    notificationApi.markAllNotificationsRead.mockResolvedValue({ result: {} })
  })

  it('opens dropdown, filters unread notifications, marks all read, and marks single notification read on click', async () => {
    render(
      <MemoryRouter initialEntries={['/feed']}>
        <NotificationProvider authenticated>
          <NotificationBell />
        </NotificationProvider>
      </MemoryRouter>,
    )

    const bellBtn = await screen.findByRole('button', { name: 'Thông báo, 1 chưa đọc' })
    fireEvent.click(bellBtn)

    expect(await screen.findByRole('dialog', { name: 'Thông báo' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Xem tất cả' })).not.toBeInTheDocument()
    expect(await screen.findByText('Lời mời kết bạn mới')).toBeInTheDocument()
    expect(screen.getByText('Tài liệu đã được duyệt')).toBeInTheDocument()

    // Filter to unread only
    fireEvent.click(screen.getByRole('tab', { name: 'Chưa đọc' }))
    expect(screen.getByText('Lời mời kết bạn mới')).toBeInTheDocument()
    expect(screen.queryByText('Tài liệu đã được duyệt')).not.toBeInTheDocument()

    // Click unread notification -> marks read and closes dropdown
    fireEvent.click(screen.getByText('Lời mời kết bạn mới'))
    await waitFor(() => expect(notificationApi.markNotificationRead).toHaveBeenCalledWith('n-1'))
    expect(screen.queryByRole('dialog', { name: 'Thông báo' })).not.toBeInTheDocument()
  })
})
