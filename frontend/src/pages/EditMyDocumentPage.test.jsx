import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import EditMyDocumentPage from './EditMyDocumentPage'
import { getAcademicCatalog } from '../services/academicApi'
import { getMyDocumentDetail, submitMyDocumentForReview, updateMyDocument } from '../services/documentApi'

vi.mock('../services/academicApi', () => ({ getAcademicCatalog: vi.fn() }))
vi.mock('../services/documentApi', () => ({
  getMyDocumentDetail: vi.fn(),
  submitMyDocumentForReview: vi.fn(),
  updateMyDocument: vi.fn(),
}))

describe('EditMyDocumentPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getAcademicCatalog.mockResolvedValue({ result: [{
      id: 'faculty-id', name: 'Khoa CNTT', majors: [{
        id: 'major-id', name: 'Công nghệ phần mềm', subjects: [{
          id: 'subject-id', code: 'INT1301', name: 'Cấu trúc dữ liệu',
        }],
      }],
    }] })
    getMyDocumentDetail.mockResolvedValue({ result: { document: {
      id: 'document-id', title: 'Bài giảng cũ', description: '',
      documentType: 'LECTURE_NOTE', semester: 'SECOND', academicYear: '2025-2026',
      subjectCode: 'INT1301', subjectName: 'Cấu trúc dữ liệu',
      fileType: 'PDF', fileName: 'lecture.pdf', fileSize: 1024, status: 'DRAFT',
    } } })
    updateMyDocument.mockResolvedValue({ result: {} })
  })

  it('keeps the existing semester and year when changing the type to course outline', async () => {
    render(<MemoryRouter initialEntries={['/my-documents/document-id/edit']}>
      <Routes><Route path="/my-documents/:id/edit" element={<EditMyDocumentPage authenticated />} /></Routes>
    </MemoryRouter>)

    await screen.findByRole('radio', { name: 'Đề cương' })
    expect(screen.getByLabelText('Học kỳ')).toHaveValue('SECOND')
    expect(screen.getByLabelText('Năm học')).toHaveValue('2025-2026')
    fireEvent.click(screen.getByRole('radio', { name: 'Đề cương' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    await waitFor(() => expect(updateMyDocument).toHaveBeenCalledWith('document-id', expect.objectContaining({
      documentType: 'COURSE_OUTLINE', semester: 'SECOND', academicYear: '2025-2026',
    }), null))
  })

  it('lets the owner change semester and year using dropdowns', async () => {
    render(<MemoryRouter initialEntries={['/my-documents/document-id/edit']}>
      <Routes><Route path="/my-documents/:id/edit" element={<EditMyDocumentPage authenticated />} /></Routes>
    </MemoryRouter>)

    const semester = await screen.findByLabelText('Học kỳ')
    const academicYear = screen.getByLabelText('Năm học')
    expect(semester.tagName).toBe('SELECT')
    expect(academicYear.tagName).toBe('SELECT')
    fireEvent.change(semester, { target: { value: 'SUMMER' } })
    fireEvent.change(academicYear, { target: { value: '2026-2027' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    await waitFor(() => expect(updateMyDocument).toHaveBeenCalledWith('document-id', expect.objectContaining({
      semester: 'SUMMER', academicYear: '2026-2027',
    }), null))
  })
})
