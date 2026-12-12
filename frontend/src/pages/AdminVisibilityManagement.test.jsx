import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import AdminDocumentsPage from './AdminDocumentsPage'
import AdminPostsPage from './AdminPostsPage'
import * as api from '../services/adminApi'

vi.mock('../services/adminApi', () => ({
  getModerationDocuments: vi.fn(), getModerationStats: vi.fn(), moderateDocument: vi.fn(),
  getModerationPosts: vi.fn(), getModerationPostStats: vi.fn(), moderatePost: vi.fn(),
  getModerationDocument: vi.fn(), getModerationDocumentPreview: vi.fn(), exportModerationDocuments: vi.fn(),
  getDocumentAiModeration: vi.fn(), getPostAiModeration: vi.fn(), reanalyzeDocumentWithAi: vi.fn(), reanalyzePostWithAi: vi.fn(),
}))

beforeEach(() => {
  vi.resetAllMocks()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

function open(kind, canHide = true) {
  let hidden = false
  const list = kind === 'post' ? api.getModerationPosts : api.getModerationDocuments
  const change = kind === 'post' ? api.moderatePost : api.moderateDocument
  list.mockImplementation(async () => ({ result: { items: [{
    id: 'item-1', versionId: 'version-1', title: 'Tài liệu kiểm thử', content: 'Bài viết kiểm thử',
    status: hidden ? 'HIDDEN' : kind === 'post' ? 'PUBLISHED' : 'APPROVED',
    visibilityStatus: hidden ? 'HIDDEN' : 'PUBLISHED', versionStatus: 'APPROVED',
    everPublished: true, fileType: 'TXT', scanStatus: 'CLEAN',
  }], totalElements: 1 } }))
  change.mockImplementation(async (_id, action) => { hidden = action === 'HIDDEN'; return {} })
  api.getModerationStats.mockImplementation(async () => ({ result: { hidden: hidden ? 1 : 0 } }))
  api.getModerationPostStats.mockImplementation(async () => ({ result: { hidden: hidden ? 1 : 0 } }))
  const Page = kind === 'post' ? AdminPostsPage : AdminDocumentsPage
  render(<MemoryRouter><Page permissions={{ canHide, canApprove: false, canReject: false }} /></MemoryRouter>)
  return { list, change }
}

it.each(['document', 'post'])('hides and restores a %s directly from the management list', async (kind) => {
  const { list, change } = open(kind)
  fireEvent.click(await screen.findByRole('button', { name: kind === 'post' ? 'Ẩn bài viết' : 'Ẩn tài liệu' }))
  expect(within(screen.getByRole('tab', { name: 'Đã ẩn' })).getByText('0')).toBeInTheDocument()
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do ẩn' }), { target: { value: 'Cần kiểm tra lại' } })
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ẩn' }))
  expect(await screen.findByRole('button', { name: 'Khôi phục hiển thị' })).toBeInTheDocument()
  expect(screen.getByText(kind === 'post' ? 'Đã ẩn bài viết.' : 'Đã ẩn tài liệu.')).toBeInTheDocument()
  await waitFor(() => expect(within(screen.getByRole('tab', { name: 'Đã ẩn' })).getByText('1')).toBeInTheDocument())
  fireEvent.click(screen.getByRole('tab', { name: 'Đã ẩn' }))
  await waitFor(() => expect(list).toHaveBeenLastCalledWith(
    expect.objectContaining(kind === 'post' ? { status: 'HIDDEN' } : { status: 'HIDDEN', versionStatus: '' }), expect.anything(),
  ))
  const restore = screen.getByRole('button', { name: 'Khôi phục hiển thị' })
  await waitFor(() => expect(restore).toBeEnabled())
  fireEvent.click(restore)
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do khôi phục' }), { target: { value: 'Đã xác minh' } })
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận khôi phục' }))
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2))
  expect(await screen.findByText(kind === 'post' ? 'Đã khôi phục hiển thị bài viết.' : 'Đã khôi phục hiển thị tài liệu.')).toBeInTheDocument()
  await waitFor(() => expect(within(screen.getByRole('tab', { name: 'Đã ẩn' })).getByText('0')).toBeInTheDocument())
})

it.each(['document', 'post'])('does not offer hiding a %s without permission', async (kind) => {
  open(kind, false)
  expect(await screen.findByText(kind === 'post' ? 'Bài viết kiểm thử' : 'Tài liệu kiểm thử')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Ẩn bài viết|Ẩn tài liệu/ })).not.toBeInTheDocument()
})
