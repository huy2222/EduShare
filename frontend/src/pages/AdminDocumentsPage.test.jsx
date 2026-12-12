import { MemoryRouter } from 'react-router-dom'
import { act, fireEvent, render as renderPage, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AdminDocumentsPage from './AdminDocumentsPage'
import { getDocumentAiModeration, getModerationDocument, getModerationDocuments, getModerationStats } from '../services/adminApi'

const render = (ui) => renderPage(<MemoryRouter>{ui}</MemoryRouter>)

vi.mock('../services/adminApi', () => ({
  getModerationDocuments: vi.fn(),
  getModerationStats: vi.fn(),
  getModerationDocument: vi.fn(),
  getDocumentAiModeration: vi.fn(),
  reanalyzeDocumentWithAi: vi.fn(),
  getPostAiModeration: vi.fn(),
  reanalyzePostWithAi: vi.fn(),
  getModerationDocumentPreview: vi.fn(),
  exportModerationDocuments: vi.fn(),
  moderateDocument: vi.fn(),
}))

afterEach(() => {
  vi.useRealTimers()
})

describe('AdminDocumentsPage automatic refresh', () => {
  it('shows a newly uploaded document without reloading the page', async () => {
    vi.useFakeTimers()
    const newDocument = {
      id: 'new-document',
      title: 'Tài liệu vừa tải lên',
      fileName: 'tai-lieu.pdf',
      fileType: 'PDF',
      fileSize: 2048,
      scanStatus: 'CLEAN',
      status: 'PENDING',
      previewStatus: 'NOT_REQUIRED',
    }

    getModerationDocuments
      .mockResolvedValueOnce({ result: { items: [], totalElements: 0 } })
      .mockResolvedValue({ result: { items: [newDocument], totalElements: 1 } })
    getModerationStats.mockResolvedValue({
      result: { pending: 1, approvedToday: 0, rejectedToday: 0, total: 1 },
    })

    render(<AdminDocumentsPage mode="moderation" />)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.queryByText('Tài liệu vừa tải lên')).not.toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })

    expect(screen.getByText('Tài liệu vừa tải lên')).toBeInTheDocument()
    expect(getModerationDocuments).toHaveBeenCalledTimes(2)
  })
})

it('opens a direct review without loading the document list or statistics', async () => {
  vi.clearAllMocks()
  getModerationDocument.mockResolvedValue({ result: {
    id: 'doc-review', title: 'Tài liệu cần duyệt', fileName: 'review.txt',
    fileType: 'TXT', scanStatus: 'CLEAN', status: 'PENDING', previewStatus: 'NOT_REQUIRED',
  } })
  getDocumentAiModeration.mockResolvedValue({ result: null })

  render(<AdminDocumentsPage mode="review" reviewId="doc-review" onExit={vi.fn()} />)

  expect(await screen.findByRole('dialog', { name: 'Tài liệu cần duyệt' })).toBeInTheDocument()
  expect(getModerationDocuments).not.toHaveBeenCalled()
  expect(getModerationStats).not.toHaveBeenCalled()
})

describe('AdminDocumentsPage management loading', () => {
  const document = {
    id: 'doc-1', title: 'Bài giảng React', fileName: 'react.pdf', fileType: 'PDF',
    fileSize: 2048, scanStatus: 'CLEAN', status: 'APPROVED', previewStatus: 'NOT_REQUIRED',
  }

  it('shows the document list while statistics are still loading', async () => {
    vi.clearAllMocks()
    getModerationDocuments.mockResolvedValue({ result: { items: [document], totalElements: 1 } })
    getModerationStats.mockReturnValue(new Promise(() => {}))

    render(<AdminDocumentsPage mode="management" />)

    expect(await screen.findByText('Bài giảng React')).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Đang tải danh sách tài liệu…' })).not.toBeInTheDocument()
  })

  it('does not reload statistics when a filter changes', async () => {
    vi.clearAllMocks()
    getModerationDocuments.mockResolvedValue({ result: { items: [document], totalElements: 1 } })
    getModerationStats.mockResolvedValue({ result: { pending: 0, approved: 1, rejected: 0, total: 1 } })

    render(<AdminDocumentsPage mode="management" />)
    await screen.findByText('Bài giảng React')
    await waitFor(() => expect(getModerationStats).toHaveBeenCalledTimes(1))

    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc định dạng' }), { target: { value: 'pdf' } })
    await waitFor(() => expect(getModerationDocuments).toHaveBeenCalledTimes(2))
    expect(getModerationStats).toHaveBeenCalledTimes(1)
  })

  it('keeps the document list visible when statistics fail', async () => {
    vi.clearAllMocks()
    getModerationDocuments.mockResolvedValue({ result: { items: [document], totalElements: 1 } })
    getModerationStats.mockRejectedValue(new Error('Không thể tải thống kê'))

    render(<AdminDocumentsPage mode="management" />)

    expect(await screen.findByText('Bài giảng React')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải thống kê')
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    await waitFor(() => expect(getModerationStats).toHaveBeenCalledTimes(2))
    expect(getModerationDocuments).toHaveBeenCalledTimes(1)
  })

  it('keeps current rows visible and blocks their actions while a new filter loads', async () => {
    vi.clearAllMocks()
    let resolveFiltered
    const filteredDocument = { ...document, id: 'doc-2', title: 'Bài giảng Java' }
    getModerationDocuments
      .mockResolvedValueOnce({ result: { items: [document], totalElements: 1 } })
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFiltered = resolve }))
    getModerationStats.mockResolvedValue({ result: { pending: 0, approved: 1, rejected: 0, total: 1 } })

    render(<AdminDocumentsPage mode="management" />)
    expect(await screen.findByText('Bài giảng React')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc định dạng' }), { target: { value: 'pdf' } })
    await waitFor(() => expect(getModerationDocuments).toHaveBeenCalledTimes(2))
    expect(screen.getByText('Bài giảng React')).toBeInTheDocument()
    expect(screen.getByText(/Đang cập nhật…/)).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Đang tải danh sách tài liệu…' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chi tiết' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Xuất báo cáo' })).toBeDisabled()

    await act(async () => resolveFiltered({ result: { items: [filteredDocument], totalElements: 1 } }))
    expect(await screen.findByText('Bài giảng Java')).toBeInTheDocument()
    expect(screen.queryByText('Bài giảng React')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chi tiết' })).toBeEnabled()
  })

  it('aborts an outdated filter request and ignores its late response', async () => {
    vi.clearAllMocks()
    let resolveOutdated
    const newestDocument = { ...document, id: 'doc-3', title: 'Bài giảng Spring' }
    getModerationDocuments
      .mockResolvedValueOnce({ result: { items: [document], totalElements: 1 } })
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOutdated = resolve }))
      .mockResolvedValueOnce({ result: { items: [newestDocument], totalElements: 1 } })
    getModerationStats.mockResolvedValue({ result: { pending: 0, approved: 1, rejected: 0, total: 1 } })

    render(<AdminDocumentsPage mode="management" />)
    expect(await screen.findByText('Bài giảng React')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc định dạng' }), { target: { value: 'pdf' } })
    await waitFor(() => expect(getModerationDocuments).toHaveBeenCalledTimes(2))
    const outdatedSignal = getModerationDocuments.mock.calls[1][1].signal

    fireEvent.click(screen.getByRole('tab', { name: 'Đã duyệt' }))
    await waitFor(() => expect(getModerationDocuments).toHaveBeenCalledTimes(3))
    expect(outdatedSignal.aborted).toBe(true)
    expect(await screen.findByText('Bài giảng Spring')).toBeInTheDocument()

    await act(async () => resolveOutdated({ result: { items: [{ ...document, title: 'Kết quả cũ' }], totalElements: 1 } }))
    expect(screen.getByText('Bài giảng Spring')).toBeInTheDocument()
    expect(screen.queryByText('Kết quả cũ')).not.toBeInTheDocument()
  })
})

it('keeps review actions available while switching between AI and document information', async () => {
  vi.clearAllMocks()
  const document = {
    id: 'doc-1', title: 'Bài giảng NodeJS', description: 'Nội dung học về Event Loop.',
    fileName: 'nodejs.docx', fileType: 'DOCX', fileSize: 4096,
    documentType: 'LECTURE_NOTE', subjectCode: 'WEB101', subjectName: 'Lập trình Web',
    uploaderName: 'Nguyễn An', uploaderEmail: 'an@example.com',
    scanStatus: 'CLEAN', status: 'PENDING', previewStatus: 'NOT_REQUIRED',
  }
  getModerationDocuments.mockResolvedValue({ result: { items: [document], totalElements: 1 } })
  getModerationStats.mockResolvedValue({ result: { pending: 1, approvedToday: 0, rejectedToday: 0, total: 1 } })
  getModerationDocument.mockResolvedValue({ result: document })
  getDocumentAiModeration.mockResolvedValue({ result: null })

  render(<AdminDocumentsPage mode="moderation" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Kiểm duyệt' }))
  expect(await screen.findByRole('dialog', { name: 'Bài giảng NodeJS' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Phê duyệt' })).toBeEnabled()

  const separator = screen.getByRole('separator', { name: 'Điều chỉnh độ rộng bản xem trước và khu vực phân tích' })
  const layout = separator.closest('.moderation-detail-body')
  vi.spyOn(layout, 'getBoundingClientRect').mockReturnValue({ width: 1400, right: 1400 })
  fireEvent.keyDown(separator, { key: 'ArrowLeft' })
  expect(layout.style.getPropertyValue('--moderation-review-width')).toBe('41%')
  fireEvent.pointerDown(separator, { button: 0, pointerId: 1, clientX: 900 })
  fireEvent.pointerMove(separator, { pointerId: 1, clientX: 750 })
  expect(Number.parseFloat(layout.style.getPropertyValue('--moderation-review-width'))).toBeGreaterThan(40)
  fireEvent.pointerUp(separator, { pointerId: 1 })
  fireEvent.doubleClick(separator)
  expect(layout.style.getPropertyValue('--moderation-review-width')).toBe('38%')

  fireEvent.click(screen.getByRole('tab', { name: 'Thông tin tài liệu' }))
  expect(screen.getByText('Nội dung học về Event Loop.')).toBeInTheDocument()
  expect(screen.getByText('Bài giảng', { selector: 'dd' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Phê duyệt' })).toBeEnabled()

  fireEvent.click(screen.getByRole('tab', { name: 'Khu vực xem xét' }))
  expect(screen.getByRole('tab', { name: 'Khu vực xem xét' })).toHaveAttribute('aria-selected', 'true')
  fireEvent.click(screen.getByRole('tab', { name: 'AI phân tích' }))
  expect(screen.getByRole('region', { name: 'Trợ lý kiểm duyệt AI' })).toBeInTheDocument()
})
