import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminPostDetailPage from './AdminPostDetailPage'
import * as api from '../services/adminApi'

vi.mock('../services/adminApi', () => ({
  getModerationPost: vi.fn(), getPostAiModeration: vi.fn(), getAdminPostHistory: vi.fn(),
  getAdminPostReports: vi.fn(), getAdminPostReportCount: vi.fn(), getPostAiReport: vi.fn(),
  getPostAttachmentPreview: vi.fn(), getPostAttachmentContent: vi.fn(), moderatePost: vi.fn(),
}))

const post = {
  id: 'post-1', versionId: 'version-1', versionStatus: 'APPROVED', status: 'PUBLISHED',
  content: 'Bài viết về Spring', authorId: 'user-1', authorName: 'Nguyễn An',
  authorEmail: 'an@example.com', visibility: 'PUBLIC', everPublished: true,
  createdAt: '2026-12-10T10:00:00', updatedAt: '2026-12-10T10:00:00',
  images: [], documents: [{ id: 'doc-1', title: 'Giáo trình', fileName: 'book.pdf',
    fileType: 'PDF', status: 'APPROVED' }], decisions: [], viewCount: 10, commentCount: 0,
}

function open(value = post) {
  api.getModerationPost.mockResolvedValue({ result: value })
  api.getPostAiModeration.mockResolvedValue({ result: { status: 'COMPLETED', contentResult: { summary: 'Nội dung phù hợp.', findings: [] } } })
  api.getAdminPostReportCount.mockResolvedValue({ result: 1 })
  api.getAdminPostHistory.mockResolvedValue({ result: [{ id: 'h1', group: 'MANAGEMENT', action: 'APPROVED',
    actorName: 'Admin', createdAt: '2026-12-10T11:00:00' }] })
  api.getAdminPostReports.mockResolvedValue({ result: [{ id: 'r1', reason: 'SPAM', status: 'PENDING',
    reporterName: 'Bình', createdAt: '2026-12-10T12:00:00' }] })
  api.getPostAttachmentPreview.mockResolvedValue(new Blob([]))
  return render(<MemoryRouter><AdminPostDetailPage id="post-1" onBack={vi.fn()} onReview={vi.fn()}
    permissions={{ canApprove: true, canReject: true, canHide: true, canSeeReports: true }} /></MemoryRouter>)
}

beforeEach(() => {
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

describe('AdminPostDetailPage', () => {
  it('shows the overview first and fetches tab data only when needed', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Nguyễn An' })).toBeInTheDocument()
    expect(screen.getByText('Nội dung phù hợp.')).toBeInTheDocument()
    expect(api.getAdminPostHistory).not.toHaveBeenCalled()
    expect(api.getAdminPostReports).not.toHaveBeenCalled()
    expect(screen.queryByRole('tab', { name: 'Bình luận' })).not.toBeInTheDocument()
    expect(api.getPostAttachmentPreview).not.toHaveBeenCalled()
    expect(screen.queryByRole('tab', { name: 'Kiểm duyệt AI' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xem kết quả phân tích AI' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Lịch sử' }))
    expect(await screen.findByText('Phê duyệt bài viết')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Báo cáo vi phạm' }))
    expect(await screen.findByText(/Bình.*10\/12\/2026/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Nội dung' }))
    expect(api.getPostAttachmentPreview).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }))
    await waitFor(() => expect(api.getPostAttachmentPreview).toHaveBeenCalledWith('post-1', 'doc-1'))
  })

  it('shows the review action only for pending posts', async () => {
    open({ ...post, versionStatus: 'PENDING', status: 'UNPUBLISHED', everPublished: false })
    expect(await screen.findByRole('heading', { name: 'Nguyễn An' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kiểm duyệt' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Kiểm duyệt AI' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Báo cáo vi phạm' })).not.toBeInTheDocument()
  })
})
