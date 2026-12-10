import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AdminDocumentsPage from './AdminDocumentsPage'
import { getDocumentAiModeration, getModerationDocument, getModerationDocuments, getModerationStats } from '../services/adminApi'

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
