import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminReportsPage from './AdminReportsPage'
import * as api from '../services/adminApi'

vi.mock('../services/adminApi', () => ({
  getAdminReports: vi.fn(),
  getAdminReportStats: vi.fn(),
  getAdminReport: vi.fn(),
  getAdminReportPreview: vi.fn(),
  startAdminReportReview: vi.fn(),
  resolveAdminReport: vi.fn(),
}))

const stats = {
  pending: 3,
  inReview: 1,
  resolved: 4,
  dismissed: 2,
  total: 10,
  documentCount: 4,
  postCount: 3,
  commentCount: 2,
  quizCount: 1,
}

const sampleReport = {
  id: 'rep-1',
  targetType: 'DOCUMENT',
  targetId: 'doc-1',
  targetTitle: 'Giáo trình Giải tích 1',
  targetContext: 'MAT101 · Giải tích 1',
  targetStatus: 'PUBLISHED',
  targetAuthorName: 'Trần Văn B',
  targetAuthorEmail: 'b@example.com',
  reporterName: 'Nguyễn Văn A',
  reporterEmail: 'a@example.com',
  reason: 'INCORRECT_INFORMATION',
  description: 'Sai công thức chương 2.',
  status: 'PENDING',
  createdAt: '2026-12-10T10:00:00',
  openReportCount: 2,
}

const sampleDetail = {
  ...sampleReport,
  document: {
    id: 'doc-1',
    title: 'Giáo trình Giải tích 1',
    description: 'Tài liệu ôn tập',
    fileName: 'giai-tich-1.pdf',
    fileType: 'PDF',
    fileSize: 2048,
    subjectCode: 'MAT101',
    subjectName: 'Giải tích 1',
    facultyName: 'Khoa Khoa học Ứng dụng',
    status: 'PUBLISHED',
    previewAvailable: false,
  },
  relatedOpenReports: [
    {
      id: 'rep-2',
      reporterName: 'Lê Thị C',
      reporterEmail: 'c@example.com',
      reason: 'WRONG_CATEGORY',
      description: 'Nhầm môn.',
      status: 'PENDING',
      createdAt: '2026-12-10T11:00:00',
    },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  api.getAdminReportStats.mockResolvedValue({ result: stats })
  api.getAdminReports.mockResolvedValue({
    result: { items: [sampleReport], page: 0, size: 10, totalElements: 1 },
  })
  api.getAdminReport.mockResolvedValue({ result: sampleDetail })
})

describe('AdminReportsPage', () => {
  it('renders report stats, filters, and opens detail view', async () => {
    render(<AdminReportsPage currentUser={{ roles: ['ADMIN'] }} />)

    expect(await screen.findByText('Giáo trình Giải tích 1')).toBeInTheDocument()
    expect(screen.getByText('2 báo cáo đang chờ')).toBeInTheDocument()
    expect(screen.getAllByText('Chờ xử lý').length).toBeGreaterThanOrEqual(2)

    fireEvent.change(screen.getByLabelText('Lọc loại nội dung'), {
      target: { value: 'POST' },
    })
    await waitFor(() =>
      expect(api.getAdminReports).toHaveBeenLastCalledWith(
        expect.objectContaining({ targetType: 'POST', status: 'PENDING', page: 0 }),
      ),
    )
  })

  it('requires a resolution note and confirms hiding target content', async () => {
    api.resolveAdminReport.mockResolvedValue({
      result: {
        ...sampleDetail,
        status: 'RESOLVED',
        resolutionAction: 'HIDE_TARGET',
        resolutionNote: 'Đã xác nhận sai nội dung.',
        reviewerName: 'Admin',
        reviewedAt: '2026-12-10T12:00:00',
      },
    })

    render(<AdminReportsPage currentUser={{ roles: ['ADMIN'] }} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Xem & xử lý' }))
    expect(await screen.findByText('Báo cáo đang chờ khác (1)')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ẩn tài liệu' }))
    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận ẩn tài liệu' })
    expect(within(dialog).getByRole('button', { name: 'Xác nhận ẩn' })).toBeDisabled()

    fireEvent.change(within(dialog).getByLabelText(/Ghi chú xử lý/), {
      target: { value: 'Đã xác nhận sai nội dung.' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận ẩn' }))

    await waitFor(() =>
      expect(api.resolveAdminReport).toHaveBeenCalledWith('rep-1', {
        action: 'HIDE_TARGET',
        resolutionNote: 'Đã xác nhận sai nội dung.',
        closeOtherOpenReports: true,
      }),
    )
    expect(await screen.findByText('Đã xác nhận vi phạm và ẩn tài liệu.')).toBeInTheDocument()
  })

  it('allows dismissing a report and enforces read-only view for REPORT_VIEW', async () => {
    render(<AdminReportsPage currentUser={{ roles: [], permissions: ['REPORT_VIEW'] }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Xem & xử lý' }))

    expect(await screen.findByText(/chỉ có quyền xem/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xác nhận ẩn tài liệu' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Từ chối báo cáo' })).not.toBeInTheDocument()
  })

  it('displays reported quiz questions and allows hiding a reported quiz', async () => {
    const quizReport = {
      ...sampleReport,
      id: 'rep-quiz-1',
      targetType: 'QUIZ',
      targetId: 'quiz-1',
      targetTitle: 'Quiz Java Chương 1',
      targetContext: 'IT101 · Lập trình Java',
      openReportCount: 1,
    }
    const quizDetail = {
      ...quizReport,
      quiz: {
        id: 'quiz-1',
        title: 'Quiz Java Chương 1',
        description: 'Ôn tập OOP',
        subjectCode: 'IT101',
        subjectName: 'Lập trình Java',
        facultyName: 'CNTT',
        difficulty: 'BASIC',
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        questionCount: 1,
        attemptCount: 4,
        questions: [
          {
            id: 'q1',
            orderIndex: 0,
            questionType: 'SINGLE_CHOICE',
            content: '1 + 1 bằng mấy?',
            explanation: 'Phép cộng cơ bản',
            points: 1,
            options: [
              { id: 'o1', content: '3', correct: true },
              { id: 'o2', content: '2', correct: false },
            ],
          },
        ],
      },
      relatedOpenReports: [],
    }
    api.getAdminReports.mockResolvedValue({
      result: { items: [quizReport], page: 0, size: 10, totalElements: 1 },
    })
    api.getAdminReport.mockResolvedValue({ result: quizDetail })
    api.resolveAdminReport.mockResolvedValue({
      result: {
        ...quizDetail,
        status: 'RESOLVED',
        resolutionAction: 'HIDE_TARGET',
        resolutionNote: 'Đáp án sai.',
        quiz: { ...quizDetail.quiz, status: 'HIDDEN', hiddenReason: 'Đáp án sai.' },
      },
    })

    render(<AdminReportsPage currentUser={{ roles: ['ADMIN'] }} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Xem & xử lý' }))
    expect(await screen.findByText('1 + 1 bằng mấy?')).toBeInTheDocument()
    expect(screen.getByText('Đáp án đúng')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ẩn bộ quiz' }))
    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận ẩn bộ quiz' })
    fireEvent.change(within(dialog).getByLabelText(/Ghi chú xử lý/), {
      target: { value: 'Đáp án sai.' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận ẩn' }))

    await waitFor(() =>
      expect(api.resolveAdminReport).toHaveBeenCalledWith('rep-quiz-1', {
        action: 'HIDE_TARGET',
        resolutionNote: 'Đáp án sai.',
        closeOtherOpenReports: true,
      }),
    )
    expect(await screen.findByText('Đã xác nhận vi phạm và ẩn bộ quiz.')).toBeInTheDocument()
  })

  it('renders navigation links to reported document, post, and attached document based on permissions', async () => {
    const { rerender } = render(<AdminReportsPage currentUser={{ roles: ['ADMIN'] }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Xem & xử lý' }))
    expect(await screen.findByRole('link', { name: 'Chi tiết quản trị' })).toHaveAttribute('href', '/admin/documents/doc-1')
    expect(screen.getByRole('link', { name: 'Xem tài liệu' })).toHaveAttribute('href', '/documents/doc-1')

    rerender(<AdminReportsPage currentUser={{ roles: [], permissions: ['REPORT_VIEW'] }} />)
    expect(screen.queryByRole('link', { name: 'Chi tiết quản trị' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Xem tài liệu' })).toHaveAttribute('href', '/documents/doc-1')

    const postReport = {
      ...sampleReport,
      id: 'rep-post-1',
      targetType: 'POST',
      targetId: 'post-1',
      targetTitle: 'Bài viết sai lệch',
      targetStatus: 'PUBLISHED',
    }
    api.getAdminReports.mockResolvedValueOnce({
      result: { items: [postReport], page: 0, size: 10, totalElements: 1 },
    })
    api.getAdminReport.mockResolvedValueOnce({
      result: {
        ...postReport,
        post: {
          id: 'post-1',
          content: 'Nội dung bài viết',
          visibility: 'PUBLIC',
          status: 'PUBLISHED',
          images: [],
          documents: [{ id: 'doc-att-1', title: 'PDF đính kèm', fileName: 'att.pdf', fileType: 'PDF', status: 'PUBLISHED' }],
        },
        relatedOpenReports: [],
      },
    })
    rerender(<AdminReportsPage key="post-view" currentUser={{ roles: ['ADMIN'] }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Xem & xử lý' }))
    expect(await screen.findByRole('link', { name: 'Chi tiết quản trị' })).toHaveAttribute('href', '/admin/posts/post-1')
    expect(screen.getByRole('link', { name: 'Xem bài viết' })).toHaveAttribute('href', '/posts/post-1')
    expect(screen.getByRole('link', { name: 'Mở tài liệu' })).toHaveAttribute('href', '/admin/documents/doc-att-1')
  })

  it('shows restore button only when user has the matching target permission', async () => {
    const resolvedDocReport = {
      ...sampleReport,
      id: 'rep-doc-hidden',
      targetType: 'DOCUMENT',
      status: 'RESOLVED',
      targetStatus: 'HIDDEN',
      resolutionAction: 'HIDE_TARGET',
    }
    api.getAdminReports.mockResolvedValue({
      result: { items: [resolvedDocReport], page: 0, size: 10, totalElements: 1 },
    })
    api.getAdminReport.mockResolvedValue({
      result: { ...resolvedDocReport, relatedOpenReports: [] },
    })

    const { rerender } = render(
      <AdminReportsPage
        currentUser={{ roles: [], permissions: ['REPORT_VIEW', 'QUIZ_HIDE'] }}
        initialReportId="rep-doc-hidden"
      />,
    )
    expect(await screen.findByText(/Đã xác nhận & ẩn tài liệu/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Khôi phục hiển thị/ })).not.toBeInTheDocument()

    rerender(
      <AdminReportsPage
        currentUser={{ roles: [], permissions: ['REPORT_VIEW', 'DOCUMENT_HIDE'] }}
        initialReportId="rep-doc-hidden"
      />,
    )
    expect(screen.getByRole('button', { name: /Khôi phục hiển thị tài liệu/ })).toBeInTheDocument()
  })
})
