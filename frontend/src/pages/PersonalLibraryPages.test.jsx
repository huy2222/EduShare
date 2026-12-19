import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { DownloadHistoryPage, MyDocumentsPage } from './WorkspacePages'
import { FavoriteDocumentsPage } from './SettingsFavoritesPages'
import { getMyDocuments } from '../services/documentApi'
import { downloadPublishedDocument, getFavoriteDocuments, setDocumentFavorite } from '../services/libraryApi'
import { recordDownloadEntry } from '../services/downloadHistory'

vi.mock('../services/documentApi', () => ({
  getMyDocuments: vi.fn(),
}))

vi.mock('../services/libraryApi', () => ({
  getFavoriteDocuments: vi.fn(),
  setDocumentFavorite: vi.fn(),
  downloadPublishedDocument: vi.fn(),
}))

describe('Personal Library pages', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    getMyDocuments.mockResolvedValue({
      result: {
        items: [],
        totalElements: 0,
        statusCounts: { APPROVED: 0, PENDING: 0, REJECTED: 0 },
      },
    })
    getFavoriteDocuments.mockResolvedValue({
      result: { items: [], total: 0, hasNext: false },
    })
    setDocumentFavorite.mockResolvedValue({ result: null })
    downloadPublishedDocument.mockResolvedValue(undefined)
  })

  it('renders MyDocumentsPage inside PersonalLibraryLayout without the redundant sidebar', async () => {
    getMyDocuments.mockResolvedValueOnce({
      result: {
        items: [
          {
            id: 'doc-approved',
            title: 'Đề cương Lập trình hướng đối tượng',
            subjectCode: 'INT1306',
            subjectName: 'Lập trình hướng đối tượng',
            fileType: 'PDF',
            fileSize: 28672,
            status: 'APPROVED',
            viewCount: 12,
            downloadCount: 4,
            averageRating: 4.5,
            commentCount: 2,
            createdAt: '2026-12-10T09:00:00',
          },
          {
            id: 'doc-rejected',
            title: 'Ghi chú nháp môn Mạng',
            subjectCode: 'INT1308',
            subjectName: 'Mạng máy tính',
            fileType: 'DOCX',
            fileSize: 10240,
            status: 'REJECTED',
            moderationReason: 'Thiếu trang bìa môn học',
            createdAt: '2026-12-11T09:00:00',
          },
        ],
        totalElements: 2,
        statusCounts: { APPROVED: 1, PENDING: 0, REJECTED: 1 },
      },
    })

    render(
      <MemoryRouter initialEntries={['/my-documents']}>
        <MyDocumentsPage authenticated currentUser={{ fullName: 'Hoàng Thiện' }} />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Thư viện cá nhân' })).toBeInTheDocument()
    expect(screen.queryByText('Không gian cá nhân')).not.toBeInTheDocument()
    expect(await screen.findByText('Đề cương Lập trình hướng đối tượng')).toBeInTheDocument()
    expect(screen.getByText('Lý do từ chối: Thiếu trang bìa môn học')).toBeInTheDocument()

    const tabs = within(screen.getByRole('tablist', { name: 'Lọc trạng thái tài liệu' }))
    fireEvent.click(tabs.getByRole('tab', { name: /Đã duyệt/ }))
    expect(screen.getByText('Đề cương Lập trình hướng đối tượng')).toBeInTheDocument()
    expect(screen.queryByText('Ghi chú nháp môn Mạng')).not.toBeInTheDocument()
  })

  it('displays hidden documents with Đã ẩn badge and filters them under Đã ẩn tab', async () => {
    getMyDocuments.mockResolvedValueOnce({
      result: {
        items: [
          {
            id: 'doc-approved',
            title: 'Giáo trình React SPA',
            subjectCode: 'INT1420',
            subjectName: 'Lập trình Web',
            fileType: 'PDF',
            fileSize: 29696,
            status: 'APPROVED',
            viewCount: 10,
            downloadCount: 3,
            averageRating: 4.5,
            commentCount: 0,
            createdAt: '2026-12-10T09:00:00',
          },
          {
            id: 'doc-hidden',
            title: 'Đề cương OOP bị ẩn',
            subjectCode: 'INT1306',
            subjectName: 'Lập trình hướng đối tượng',
            fileType: 'PDF',
            fileSize: 28672,
            status: 'HIDDEN',
            viewCount: 20,
            downloadCount: 5,
            averageRating: 5.0,
            commentCount: 2,
            createdAt: '2026-12-11T09:00:00',
          },
        ],
        totalElements: 2,
        statusCounts: { APPROVED: 1, PENDING: 0, REJECTED: 0, HIDDEN: 1 },
      },
    })

    render(
      <MemoryRouter initialEntries={['/my-documents']}>
        <MyDocumentsPage authenticated currentUser={{ fullName: 'Hoàng Thiện' }} />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Đề cương OOP bị ẩn')).toBeInTheDocument()
    const tabs = within(screen.getByRole('tablist', { name: 'Lọc trạng thái tài liệu' }))
    expect(tabs.getByRole('tab', { name: /Đã duyệt/ })).toHaveTextContent('1')
    expect(tabs.getByRole('tab', { name: /Đã ẩn/ })).toHaveTextContent('1')

    fireEvent.click(tabs.getByRole('tab', { name: /Đã duyệt/ }))
    expect(screen.getByText('Giáo trình React SPA')).toBeInTheDocument()
    expect(screen.queryByText('Đề cương OOP bị ẩn')).not.toBeInTheDocument()

    fireEvent.click(tabs.getByRole('tab', { name: /Đã ẩn/ }))
    expect(screen.getByText('Đề cương OOP bị ẩn')).toBeInTheDocument()
    expect(screen.queryByText('Giáo trình React SPA')).not.toBeInTheDocument()
    expect(screen.getByText('Đã ẩn', { selector: '.pl-status--hidden' })).toBeInTheDocument()
  })

  it('renders FavoritesPage with saved items and lets users unsave cleanly', async () => {
    getFavoriteDocuments.mockResolvedValue({
      result: {
        items: [{
          id: 'fav-1',
          title: 'Slide Cơ sở dữ liệu Chương 3',
          description: 'Tóm tắt mô hình quan hệ và chuẩn hóa',
          subjectCode: 'INT1310',
          subjectName: 'Cơ sở dữ liệu',
          fileType: 'PDF',
          fileSize: 40960,
          fileName: 'csdl-c3.pdf',
          author: 'Lê Minh Khoa',
          averageRating: 5,
          downloads: 18,
        }],
        total: 1,
        hasNext: false,
      },
    })

    render(
      <MemoryRouter initialEntries={['/favorites']}>
        <FavoriteDocumentsPage authenticated currentUser={{ fullName: 'Hoàng Thiện' }} />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Slide Cơ sở dữ liệu Chương 3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ lưu Slide Cơ sở dữ liệu Chương 3' }))
    await waitFor(() => expect(setDocumentFavorite).toHaveBeenCalledWith('fav-1', false))
  })

  it('shows honest empty state on DownloadHistoryPage and renders real recorded downloads', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/downloads']}>
        <DownloadHistoryPage authenticated currentUser={{ fullName: 'Hoàng Thiện' }} />
      </MemoryRouter>,
    )

    expect(screen.getByText('Chưa có lịch sử tải xuống trên trình duyệt này')).toBeInTheDocument()
    expect(screen.queryByText('128 MB')).not.toBeInTheDocument()
    unmount()

    recordDownloadEntry({
      id: 'doc-real-1',
      title: 'Đề thi mẫu CTDL & Giải thuật',
      fileName: 'ctdl-de-thi.pdf',
      fileType: 'PDF',
      fileSize: 51200,
      subjectCode: 'INT1301',
      subjectName: 'Cấu trúc dữ liệu và Giải thuật',
    })

    render(
      <MemoryRouter initialEntries={['/downloads']}>
        <DownloadHistoryPage authenticated currentUser={{ fullName: 'Hoàng Thiện' }} />
      </MemoryRouter>,
    )

    expect(screen.getByText('Đề thi mẫu CTDL & Giải thuật')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xóa lịch sử' }))
    expect(screen.getByText('Chưa có lịch sử tải xuống trên trình duyệt này')).toBeInTheDocument()
  })
})
