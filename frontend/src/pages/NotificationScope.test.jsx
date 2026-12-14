import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { NotificationsPage } from './WorkspacePages'
import { useNotifications } from '../components/NotificationProvider'

vi.mock('../components/NotificationProvider', () => ({ useNotifications: vi.fn() }))
vi.mock('./ProfilePages', () => ({ ProfileShell: ({ children }) => <div>{children}</div>, ProfileIcon: () => null }))
const markRead = vi.fn().mockResolvedValue(undefined)
beforeEach(() => {
  vi.clearAllMocks()
  useNotifications.mockReturnValue({
    notifications: [
      { id: 'admin', type: 'DOCUMENT_PENDING_REVIEW', title: 'Tài liệu cần duyệt', read: false },
      { id: 'personal', type: 'POST_LIKED', title: 'Bài viết được thích', read: false },
    ],
    loading: false, error: '', loadNotifications: vi.fn(), markRead,
  })
})
it('shows and marks only administrative notifications in the admin workspace', async () => {
  render(<MemoryRouter><NotificationsPage admin /></MemoryRouter>)
  expect(screen.getByText('Tài liệu cần duyệt')).toBeInTheDocument()
  expect(screen.queryByText('Bài viết được thích')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu tất cả là đã đọc' }))
  await waitFor(() => expect(markRead).toHaveBeenCalledExactlyOnceWith('admin'))
})
it('keeps administrative notifications out of the personal inbox', () => {
  render(<MemoryRouter><NotificationsPage /></MemoryRouter>)
  expect(screen.getByText('Bài viết được thích')).toBeInTheDocument()
  expect(screen.queryByText('Tài liệu cần duyệt')).not.toBeInTheDocument()
})
