import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MyDocumentDetailPage from './MyDocumentDetailPage'
import { deleteMyDocument, getMyDocumentDetail } from '../services/documentApi'

vi.mock('../services/documentApi', () => ({
  getMyDocumentDetail: vi.fn(),
  deleteMyDocument: vi.fn(),
}))

vi.mock('./HomePage', () => ({
  HomeHeader: () => <header>Mock Header</header>,
}))

const sampleDetail = {
  document: {
    id: 'doc-123',
    title: 'Slide Cấu trúc dữ liệu Chương 1',
    status: 'PENDING',
    subjectName: 'Cấu trúc dữ liệu và giải thuật',
    subjectCode: 'IT201',
    documentType: 'LECTURE_NOTE',
    fileName: 'chuong-1.pdf',
    fileType: 'PDF',
    fileSize: 120000,
    createdAt: '2026-12-10T10:00:00',
  },
  history: [],
  versions: [],
  averageRating: 0,
  ratingCount: 0,
  commentCount: 0,
  relatedDocuments: [],
}

function renderPage(currentUser = { id: 'u1', roles: ['USER'], permissions: ['DOCUMENT_DELETE_OWN'] }) {
  return render(
    <MemoryRouter initialEntries={['/my-documents/doc-123']}>
      <Routes>
        <Route path="/my-documents/:id" element={<MyDocumentDetailPage authenticated currentUser={currentUser} />} />
        <Route path="/my-documents" element={<div>My Documents List</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('MyDocumentDetailPage delete document flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getMyDocumentDetail.mockResolvedValue({ result: sampleDetail })
  })

  it('opens confirmation modal and cancels without calling delete API', async () => {
    renderPage()

    const deleteButton = await screen.findByRole('button', { name: /Xóa tài liệu/i })
    fireEvent.click(deleteButton)

    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Slide Cấu trúc dữ liệu Chương 1')

    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(deleteMyDocument).not.toHaveBeenCalled()
  })

  it('deletes document after confirmation and navigates to /my-documents', async () => {
    deleteMyDocument.mockResolvedValue({ code: 1000 })
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /Xóa tài liệu/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa' }))

    await waitFor(() => expect(deleteMyDocument).toHaveBeenCalledWith('doc-123'))
    expect(await screen.findByText('My Documents List')).toBeInTheDocument()
  })

  it('shows inline error in modal when delete API fails', async () => {
    deleteMyDocument.mockRejectedValue(new Error('Bạn không có quyền xóa tài liệu này.'))
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /Xóa tài liệu/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn không có quyền xóa tài liệu này.')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  it('hides delete button when user lacks delete permission', async () => {
    renderPage({ id: 'u1', roles: ['USER'], permissions: ['DOCUMENT_VIEW'] })
    await screen.findByRole('button', { name: /Chỉnh sửa/i })
    expect(screen.queryByRole('button', { name: /Xóa tài liệu/i })).not.toBeInTheDocument()
  })

  it('displays hidden status tag, banner, and hide reason for HIDDEN documents', async () => {
    getMyDocumentDetail.mockResolvedValueOnce({
      result: {
        ...sampleDetail,
        document: {
          ...sampleDetail.document,
          status: 'HIDDEN',
          published: false,
        },
        history: [{
          id: 'hist-hide-1',
          action: 'HIDDEN',
          reason: 'Nội dung cần kiểm tra bản quyền',
          moderatorName: 'Quản trị viên',
          createdAt: '2026-12-12T08:00:00',
        }],
      },
    })

    renderPage()

    expect(await screen.findByText('Tài liệu đang bị ẩn bởi quản trị viên')).toBeInTheDocument()
    expect(screen.getByText(/Đã ẩn/, { selector: '.my-detail-status-tag--hidden' })).toBeInTheDocument()
    expect(screen.getByText(/Nội dung cần kiểm tra bản quyền/, { selector: '.my-detail-reason p' })).toBeInTheDocument()
  })
})
