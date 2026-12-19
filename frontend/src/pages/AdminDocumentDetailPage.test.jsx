import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminDocumentDetailPage from './AdminDocumentDetailPage'
import * as api from '../services/adminApi'
import { deleteMyDocument } from '../services/documentApi'

vi.mock('../services/documentApi', () => ({ deleteMyDocument: vi.fn() }))

vi.mock('../services/adminApi', () => ({
  getModerationDocument: vi.fn(), getAdminDocumentVersions: vi.fn(),
  getDocumentAiModeration: vi.fn(), getAdminDocumentHistory: vi.fn(),
  getAdminDocumentReports: vi.fn(), getAdminDocumentReportCount: vi.fn(),
  getModerationDocumentPreview: vi.fn(), getModerationDocumentContent: vi.fn(),
  moderateDocument: vi.fn(),
}))

const approvedDocument = {
  id: 'doc-1', title: 'Giáo trình Spring', description: 'Tài liệu học Spring',
  fileName: 'spring.pdf', fileType: 'PDF', fileSize: 2048,
  subjectCode: 'WEB101', subjectName: 'Lập trình Web', documentType: 'TEXTBOOK',
  uploaderName: 'Nguyễn An', uploaderEmail: 'an@example.com',
  status: 'APPROVED', visibilityStatus: 'PUBLISHED', everPublished: true,
  previewStatus: 'AVAILABLE', viewCount: 12, downloadCount: 3,
}

function open(document = approvedDocument, permissions = { canApprove: true, canReject: true, canHide: true, canSeeReports: true }) {
  api.getModerationDocument.mockResolvedValue({ result: document })
  api.getAdminDocumentVersions.mockResolvedValue({ result: [{ id: 'v1', status: 'APPROVED', reviewedBy: 'Admin', reviewedAt: '2026-12-10T12:00:00' }] })
  api.getDocumentAiModeration.mockResolvedValue({ result: { status: 'COMPLETED', riskLevel: 'LOW', modelUsed: 'AI model', summary: 'Nội dung phù hợp.', checks: {} } })
  api.getAdminDocumentReportCount.mockResolvedValue({ result: 1 })
  api.getAdminDocumentHistory.mockResolvedValue({ result: [{ id: 'h1', action: 'APPROVED', moderatorName: 'Admin', reason: 'Nội dung tóm tắt trong lịch sử.', createdAt: '2026-12-10T12:00:00' }] })
  api.getAdminDocumentReports.mockResolvedValue({ result: [{ id: 'r1', reason: 'COPYRIGHT', status: 'PENDING', reporterName: 'Bình', createdAt: '2026-12-10T13:00:00' }] })
  api.getModerationDocumentPreview.mockResolvedValue(new Blob([]))
  return render(<MemoryRouter><AdminDocumentDetailPage id="doc-1" permissions={permissions} onBack={vi.fn()} onReview={vi.fn()} /></MemoryRouter>)
}

beforeEach(() => {
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

describe('AdminDocumentDetailPage', () => {
  it('loads overview first and fetches history and reports only when their tabs open', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Giáo trình Spring' })).toBeInTheDocument()
    expect(screen.queryByText('Thông tin kiểm duyệt')).not.toBeInTheDocument()
    expect(screen.queryByText('Nội dung phù hợp.')).not.toBeInTheDocument()
    expect(api.getAdminDocumentHistory).not.toHaveBeenCalled()
    expect(api.getAdminDocumentReports).not.toHaveBeenCalled()
    expect(api.getModerationDocumentPreview).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('tab', { name: 'Lịch sử' }))
    expect(await screen.findByText('Đã phê duyệt')).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()
    expect(screen.queryByText('Nội dung tóm tắt trong lịch sử.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Tổng quan' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Lịch sử' }))
    expect(api.getAdminDocumentHistory).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('tab', { name: 'Báo cáo vi phạm' }))
    expect(await screen.findByText(/Bình.*10\/12\/2026/)).toBeInTheDocument()
    expect(api.getAdminDocumentReports).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('tab', { name: 'Kiểm duyệt AI' }))
    expect(screen.getByRole('region', { name: 'Trợ lý kiểm duyệt AI' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Phân tích lại' })).not.toBeInTheDocument()
    expect(api.getDocumentAiModeration).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('tab', { name: 'Nội dung' }))
    await waitFor(() => expect(api.getModerationDocumentPreview).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Bản xem trước chưa sẵn sàng.')).toBeInTheDocument()
  })

  it('shows review only for pending documents with permission', async () => {
    const pending = { ...approvedDocument, status: 'PENDING', everPublished: false }
    open(pending, { canApprove: true, canReject: false, canSeeReports: false })
    expect(await screen.findByRole('heading', { name: 'Giáo trình Spring' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kiểm duyệt' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Báo cáo vi phạm' })).not.toBeInTheDocument()
    expect(screen.queryByText('Thống kê tương tác')).not.toBeInTheDocument()
    expect(api.getAdminDocumentReportCount).not.toHaveBeenCalled()
  })

  it('requires a reason and confirmation before hiding a published document', async () => {
    api.moderateDocument.mockResolvedValue({})
    open()
    expect(await screen.findByRole('heading', { name: 'Giáo trình Spring' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('⋯'))
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn tài liệu' }))
    expect(screen.getByRole('button', { name: 'Xác nhận ẩn' })).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox', { name: 'Lý do ẩn' }), { target: { value: 'Vi phạm bản quyền' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ẩn' }))
    await waitFor(() => expect(api.moderateDocument).toHaveBeenCalledWith('doc-1', 'HIDDEN', 'Vi phạm bản quyền'))
  })

  it('restores a hidden document with a recorded reason', async () => {
    api.moderateDocument.mockResolvedValue({})
    open({ ...approvedDocument, status: 'HIDDEN', visibilityStatus: 'HIDDEN' })
    expect(await screen.findByRole('heading', { name: 'Giáo trình Spring' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('⋯'))
    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục hiển thị' }))
    expect(screen.getByRole('button', { name: 'Xác nhận khôi phục' })).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox', { name: 'Lý do khôi phục' }), { target: { value: 'Đã xác minh nội dung' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận khôi phục' }))
    await waitFor(() => expect(api.moderateDocument).toHaveBeenCalledWith('doc-1', 'RESTORED', 'Đã xác minh nội dung'))
  })

  it('allows deleting a document when user has canDelete permission', async () => {
    deleteMyDocument.mockResolvedValue({ code: 1000 })
    const onBack = vi.fn()
    api.getModerationDocument.mockResolvedValue({ result: approvedDocument })
    render(
      <MemoryRouter>
        <AdminDocumentDetailPage
          id="doc-1"
          permissions={{ canApprove: true, canReject: true, canHide: true, canDelete: true, canSeeReports: false }}
          onBack={onBack}
          onReview={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Giáo trình Spring' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('⋯'))
    fireEvent.click(screen.getByRole('button', { name: 'Xóa tài liệu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa' }))
    await waitFor(() => expect(deleteMyDocument).toHaveBeenCalledWith('doc-1'))
    expect(onBack).toHaveBeenCalled()
  })
})
