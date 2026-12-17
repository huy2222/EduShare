import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import AiModerationPanel from './AiModerationPanel'
import { getDocumentAiModeration, getPostAiModeration, reanalyzeDocumentWithAi } from '../services/adminApi'

vi.mock('../services/adminApi', () => ({
  getDocumentAiModeration: vi.fn(), getPostAiModeration: vi.fn(),
  reanalyzeDocumentWithAi: vi.fn(), reanalyzePostWithAi: vi.fn(),
}))

beforeEach(() => vi.clearAllMocks())

it('shows risk, document scope and a suggested PDF page without making a decision', async () => {
  getDocumentAiModeration.mockResolvedValue({ result: {
    id: 'report', status: 'PARTIAL', riskLevel: 'HIGH', provider: 'gemini', model: 'gemini-3.8-flash',
    modelUsed: 'gemini-3.1-flash-lite',
    summary: 'Tài liệu có quảng cáo.', checks: { spam: 'FAIL' }, recommendation: 'Admin kiểm tra trang 3.',
    documents: [{ documentVersionId: 'v1', modelUsed: 'gemini-3.1-flash-lite',
      sentToProvider: true, pdfPages: 4, status: 'COMPLETED',
      findings: [{ category: 'SPAM', severity: 'HIGH', pageNumber: 3, description: 'Quảng cáo', evidence: 'Đường dẫn quảng cáo' }] }],
  } })
  render(<AiModerationPanel kind="document" targetId="d1" previewUrl="blob:preview" />)
  expect(await screen.findByText('Tài liệu có quảng cáo.')).toBeInTheDocument()
  expect(screen.getByText('Cao')).toBeInTheDocument()
  expect(screen.getByText('Rủi ro cao · cần xem kỹ')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Điểm cần xem' })).toHaveTextContent('Nội dung rác và quảng cáo')
  expect(screen.getByText('Toàn bộ 1 tiêu chí')).toBeInTheDocument()
  expect(screen.getByText('Mô hình phân tích: gemini-3.1-flash-lite')).toBeInTheDocument()
  expect(screen.getByText('Nội dung rác hoặc quảng cáo · Cao')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Mở trang gợi ý' })).toHaveAttribute('href', 'blob:preview#page=3')
  expect(screen.queryByRole('button', { name: /Phê duyệt|Từ chối/ })).not.toBeInTheDocument()
})

it('shows category codes and severity in Vietnamese', async () => {
  getDocumentAiModeration.mockResolvedValue({ result: {
    id: 'report', status: 'COMPLETED', riskLevel: 'HIGH', model: 'gemini-3.6-flash',
    checks: { subjectConsistency: 'FAIL' },
    documents: [{ documentVersionId: 'v1', status: 'COMPLETED', findings: [
      { category: 'SUBJECT_MISMATCH', severity: 'HIGH', description: 'Môn học không khớp.' },
      { category: 'TITLE_INCONSISTENCY', severity: 'LOW', description: 'Tiêu đề chưa rõ.' },
      { category: 'Nhãn tiếng Việt', severity: 'LOW', description: 'Cần xem lại.' },
      { category: 'UNMAPPED_CODE', severity: 'MEDIUM', description: 'Cần kiểm tra.' },
    ] }],
  } })
  render(<AiModerationPanel kind="document" targetId="d1" />)
  const priority = await screen.findByRole('region', { name: 'Điểm cần xem' })
  expect(priority).toHaveTextContent('Nhãn tiếng Việt · Thấp')
  expect(priority).toHaveTextContent('Môn học không khớp · Cao')
  expect(priority).toHaveTextContent('Tiêu đề chưa phù hợp · Thấp')
  expect(priority).toHaveTextContent('Vấn đề cần xem · Trung bình')
  expect(priority).not.toHaveTextContent('SUBJECT_MISMATCH')
  expect(priority).not.toHaveTextContent('TITLE_INCONSISTENCY')
})

it('lets an admin request a new analysis', async () => {
  getDocumentAiModeration.mockResolvedValue({ result: null })
  reanalyzeDocumentWithAi.mockResolvedValue({ result: { id: 'new', status: 'PENDING', riskLevel: 'UNKNOWN', documents: [] } })
  render(<AiModerationPanel kind="document" targetId="d1" canRetry />)
  fireEvent.click(await screen.findByRole('button', { name: 'Phân tích lại' }))
  expect(reanalyzeDocumentWithAi).toHaveBeenCalledWith('d1')
  expect(await screen.findByText('Đang chờ phân tích')).toBeInTheDocument()
})

it('shows text findings when linked PDFs could not be analyzed', async () => {
  getPostAiModeration.mockResolvedValue({ result: {
    id: 'partial', status: 'PARTIAL', riskLevel: 'MEDIUM', provider: 'gemini', model: 'gemini-3.8-flash',
    findings: [{ category: 'SPAM', severity: 'MEDIUM', description: 'Nội dung bài viết chứa quảng cáo.' }],
    documents: [{ documentVersionId: 'v1', status: 'UNSUPPORTED', sentToProvider: false, findings: [] }],
  } })
  render(<AiModerationPanel kind="post" targetId="p1" />)
  expect(await screen.findByText('Nội dung bài viết chứa quảng cáo.')).toBeInTheDocument()
  expect(screen.getByText('Chưa gửi PDF đến AI')).toBeInTheDocument()
})
