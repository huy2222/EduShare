import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminPostReviewPage from './AdminPostReviewPage'
import * as api from '../services/adminApi'

vi.mock('../services/adminApi', () => ({
  getModerationPost: vi.fn(), getPostAiModeration: vi.fn(), getPostAttachmentAi: vi.fn(),
  getPostAttachmentPreview: vi.fn(), getPostAttachmentContent: vi.fn(), reanalyzePostWithAi: vi.fn(),
  reanalyzePostAttachmentAi: vi.fn(), savePostReviewDecision: vi.fn(), moderatePost: vi.fn(),
}))

const basePost = {
  id: 'post-1', versionId: 'version-1', versionStatus: 'PENDING', status: 'UNPUBLISHED',
  content: 'Nội dung bài viết', authorName: 'Nguyễn An', createdAt: '2026-12-11T10:00:00',
  images: [], documents: [{ id: 'doc-1', documentVersionId: 'doc-version-1', title: 'Giáo trình',
    fileName: 'book.pdf', fileType: 'PDF', status: 'PENDING', scanStatus: 'CLEAN',
    previewStatus: 'PENDING', reusableApproved: false, stale: false }], decisions: [],
}

function open(post = basePost, ai = null) {
  api.getModerationPost.mockResolvedValue({ result: post })
  api.getPostAiModeration.mockResolvedValue({ result: ai })
  api.getPostAttachmentAi.mockResolvedValue({ result: null })
  api.getPostAttachmentPreview.mockResolvedValue(new Blob([]))
  api.savePostReviewDecision.mockImplementation((_id, payload) => Promise.resolve({ result: {
    targetKey: payload.targetKey, documentVersionId: payload.documentVersionId,
    decision: payload.decision, reason: payload.reason,
  } }))
  api.moderatePost.mockResolvedValue({})
  const onFinished = vi.fn()
  render(<MemoryRouter><AdminPostReviewPage id="post-1" onExit={vi.fn()} onFinished={onFinished}
    permissions={{ canApprove: true, canReject: true, canReviewDocuments: false }} /></MemoryRouter>)
  return onFinished
}

beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

describe('AdminPostReviewPage', () => {
  it('saves each decision and approves only when all objects are accepted', async () => {
    const onFinished = open()
    expect(await screen.findByRole('heading', { name: 'Kiểm duyệt bài viết' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Phê duyệt bài viết' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận' }))
    await waitFor(() => expect(api.savePostReviewDecision).toHaveBeenCalledWith('post-1',
      expect.objectContaining({ targetKey: 'CONTENT', decision: 'ACCEPTED' })))
    expect(screen.getByText('Đã lưu quyết định cho Nội dung bài viết.').closest('[role="status"]'))
      .toHaveClass('app-toast')
    fireEvent.click(screen.getByRole('button', { name: /PDF.*Giáo trình/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận' }))
    await waitFor(() => expect(api.savePostReviewDecision).toHaveBeenCalledWith('post-1',
      expect.objectContaining({ targetKey: 'DOCUMENT:doc-1', documentVersionId: 'doc-version-1', decision: 'ACCEPTED' })))
    expect(screen.getByRole('button', { name: 'Phê duyệt bài viết' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt bài viết' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận quyết định' }))
    await waitFor(() => expect(api.moderatePost).toHaveBeenCalledWith('post-1', 'APPROVED', '', 'version-1'))
    expect(onFinished).toHaveBeenCalled()
  })

  it('restores persisted decisions and accepts a previously approved attachment', async () => {
    open({ ...basePost, documents: [{ ...basePost.documents[0], status: 'APPROVED', reusableApproved: true }],
      decisions: [{ targetKey: 'CONTENT', decision: 'ACCEPTED' }] })
    expect(await screen.findByRole('heading', { name: 'Kiểm duyệt bài viết' })).toBeInTheDocument()
    expect(screen.getByText('2 đối tượng cần xem xét')).toBeInTheDocument()
    const header = within(screen.getByRole('heading', { name: 'Kiểm duyệt bài viết' }).closest('header'))
    expect(header.getByText('Chấp nhận')).toBeInTheDocument()
    expect(header.getByText('Từ chối')).toBeInTheDocument()
    expect(header.getByText('Chưa kiểm duyệt')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Phê duyệt bài viết' })).toBeEnabled()
    expect(api.savePostReviewDecision).not.toHaveBeenCalled()
  })

  it('allows early final rejection after recording a reason for one object', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Kiểm duyệt bài viết' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Lý do từ chối' }), { target: { value: 'Nội dung sai' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu quyết định' }))
    await waitFor(() => expect(api.savePostReviewDecision).toHaveBeenCalledWith('post-1',
      expect.objectContaining({ targetKey: 'CONTENT', decision: 'REJECTED', reason: 'Nội dung sai' })))
    expect(screen.getByRole('button', { name: 'Từ chối bài viết' })).toBeEnabled()
    expect(screen.getByText(/Nguyên nhân: Nội dung bài viết/)).toBeInTheDocument()
  })

  it('shows the content risk separately from the aggregate post risk', async () => {
    open(basePost, { status: 'COMPLETED', riskLevel: 'HIGH', summary: 'Tài liệu cần xem',
      contentResult: { status: 'COMPLETED', riskLevel: 'LOW', summary: 'Văn bản phù hợp',
        checks: {}, findings: [], recommendation: 'Có thể xem xét' }, documents: [] })
    expect(await screen.findByText('Văn bản phù hợp')).toBeInTheDocument()
    expect(screen.getByText('Rủi ro: Thấp')).toBeInTheDocument()
    expect(screen.queryByText('Tài liệu cần xem')).not.toBeInTheDocument()
  })
})
