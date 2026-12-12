import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import FeedPage from './FeedPage'
import { getFeedPosts, getMyFeedPosts, getPostComments, createPostComment } from '../services/postApi'
import { submitReport } from '../services/reportApi'

vi.mock('../services/postApi', () => ({
  getFeedPosts: vi.fn(),
  getMyFeedPosts: vi.fn(),
  getPostComments: vi.fn(),
  createPostComment: vi.fn(),
}))
vi.mock('../services/reportApi', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, submitReport: vi.fn() }
})

function renderFeed() {
  return render(
    <MemoryRouter>
      <FeedPage currentUser={{ fullName: 'Nguyễn Văn An' }} />
    </MemoryRouter>,
  )
}

describe('feed post composer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
    getFeedPosts.mockResolvedValue({ result: { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0, hasNext: false } })
    getMyFeedPosts.mockResolvedValue({ result: { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0, hasNext: false } })
    getPostComments.mockResolvedValue({ result: { items: [], hasNext: false, totalElements: 0 } })
  })

  it('shows the personal post tab and loads the same feed card shape', async () => {
    getMyFeedPosts.mockResolvedValueOnce({
      result: {
        items: [{
          id: 'mine-1',
          author: 'Nguyễn Văn An',
          authorInitial: 'N',
          content: 'Bài viết của tôi trong bảng tin',
          audience: 'Công khai sinh viên',
          createdAt: '2026-11-29T08:00:00Z',
          reactions: 1,
          comments: 0,
          shares: 0,
          saves: 0,
          images: [],
          documents: [],
        }],
      },
    })

    render(
      <MemoryRouter initialEntries={['/feed?view=mine']}>
        <FeedPage currentUser={{ fullName: 'Nguyễn Văn An' }} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Bài viết của tôi' })).toHaveClass('is-active')
    expect(await screen.findByText('Bài viết của tôi trong bảng tin')).toBeInTheDocument()
    expect(getMyFeedPosts).toHaveBeenCalledWith(0, 10)
  })

  it('loads and saves comments through the post API', async () => {
    getFeedPosts.mockResolvedValueOnce({ result: { items: [{ id: 'post-1', author: 'Tác giả',
      content: 'Bài đã công khai', createdAt: '2026-12-10T10:00:00', reactions: 0,
      comments: 1, shares: 0, saves: 0, images: [], documents: [] }], hasNext: false } })
    getPostComments.mockResolvedValue({ result: { items: [{ id: 'comment-1', authorName: 'Bình',
      content: 'Bình luận cũ', createdAt: '2026-12-10T11:00:00' }], hasNext: false } })
    createPostComment.mockResolvedValue({ result: { id: 'comment-2', authorName: 'Nguyễn Văn An',
      content: 'Bình luận mới', createdAt: '2026-12-10T12:00:00' } })
    renderFeed()
    expect(await screen.findByText('Bài đã công khai')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Bình luận' }))
    expect(await screen.findByText('Bình luận cũ')).toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText('Viết bình luận công khai...'),
      { target: { value: 'Bình luận mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
    await waitFor(() => expect(createPostComment).toHaveBeenCalledWith('post-1', 'Bình luận mới'))
    expect(await screen.findByText('Bình luận mới')).toBeInTheDocument()
  })

  it('opens an empty initial composer from the prompt', () => {
    renderFeed()

    fireEvent.click(screen.getByRole('button', {
      name: /Nguyễn Văn An, bạn đang thắc mắc hay muốn chia sẻ tài liệu gì/i,
    }))

    const dialog = screen.getByRole('dialog', { name: 'Tạo bài viết' })
    expect(within(dialog).getByPlaceholderText('Bạn đang thắc mắc hay muốn chia sẻ tài liệu gì?')).toHaveValue('')
    expect(within(dialog).queryByText('Thêm ảnh vào bài viết')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Đính kèm tài liệu học tập')).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Đăng bài' })).toBeDisabled()
  })

  it('supports multiple images but keeps one document in each card', () => {
    renderFeed()
    fireEvent.click(screen.getByRole('button', { name: 'Ảnh / Video' }))

    const dialog = screen.getByRole('dialog', { name: 'Tạo bài viết' })
    const imageInput = within(dialog).getByLabelText('Chọn nhiều ảnh')
    expect(imageInput).toHaveAttribute('multiple')
    fireEvent.change(imageInput, {
      target: {
        files: [
          new File(['image-a'], 'so-do-mang.png', { type: 'image/png' }),
          new File(['image-b'], 'bang-dia-chi.jpg', { type: 'image/jpeg' }),
        ],
      },
    })
    expect(within(dialog).getByText('Ảnh / Video (2)')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm thẻ tài liệu' }))
    const firstDocumentInput = within(dialog).getByLabelText('Chọn tài liệu cho thẻ 1')
    expect(firstDocumentInput).not.toHaveAttribute('multiple')
    fireEvent.change(firstDocumentInput, {
      target: { files: [new File(['document-a'], 'giao-trinh.pdf', { type: 'application/pdf' })] },
    })
    expect(within(dialog).getAllByText('giao-trinh.pdf')).toHaveLength(2)

    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm thẻ tài liệu' }))
    const secondDocumentInput = within(dialog).getByLabelText('Chọn tài liệu cho thẻ 2')
    expect(secondDocumentInput).not.toHaveAttribute('multiple')
    fireEvent.change(secondDocumentInput, {
      target: { files: [new File(['document-b'], 'bai-tap.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })] },
    })
    expect(within(dialog).getByText('Tài liệu 1')).toBeInTheDocument()
    expect(within(dialog).getByText('Tài liệu 2')).toBeInTheDocument()
    expect(within(dialog).getAllByText('bai-tap.docx')).toHaveLength(2)
  })

  it('can collapse, expand, and remove an attachment section', () => {
    renderFeed()
    fireEvent.click(screen.getByRole('button', { name: 'Ảnh / Video' }))

    const dialog = screen.getByRole('dialog', { name: 'Tạo bài viết' })
    fireEvent.change(within(dialog).getByLabelText('Chọn nhiều ảnh'), {
      target: { files: [new File(['image'], 'so-do.png', { type: 'image/png' })] },
    })
    expect(within(dialog).getByAltText('so-do.png')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Thu gọn mục ảnh và video' }))
    expect(within(dialog).queryByAltText('so-do.png')).not.toBeInTheDocument()
    expect(within(dialog).getByText('Ảnh / Video (1)')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Mở rộng mục ảnh và video' }))
    expect(within(dialog).getByAltText('so-do.png')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Xóa mục ảnh và video' }))
    expect(within(dialog).queryByText('Ảnh / Video (1)')).not.toBeInTheDocument()
  })

  it('enables posting with a document without text or images', () => {
    renderFeed()
    fireEvent.click(screen.getByRole('button', { name: 'Đính kèm tài liệu' }))

    const dialog = screen.getByRole('dialog', { name: 'Tạo bài viết' })
    fireEvent.change(within(dialog).getByLabelText('Chọn tài liệu cho thẻ 1'), {
      target: { files: [new File(['document'], 'ghi-chu.pdf', { type: 'application/pdf' })] },
    })

    expect(within(dialog).getByRole('button', { name: 'Đăng bài' })).toBeEnabled()
  })

  it('renders published posts and attachments returned by the feed API', async () => {
    getFeedPosts.mockResolvedValueOnce({
      result: {
        items: [{
          id: 'post-1',
          author: 'Lê Minh Khoa',
          authorInitial: 'L',
          content: 'Bài viết thật từ API',
          audience: 'Công khai sinh viên',
          createdAt: '2026-11-29T08:00:00Z',
          reactions: 2,
          comments: 1,
          shares: 0,
          saves: 0,
          subject: 'Mạng máy tính',
          documents: [{ id: 'doc-1', title: 'Tài liệu thật', fileName: 'tai-lieu-that.pdf', fileType: 'PDF', available: true }],
          images: [],
        }],
        page: 0,
        size: 10,
        totalElements: 1,
        totalPages: 1,
        hasNext: false,
      },
    })

    renderFeed()

    expect(await screen.findByText('Bài viết thật từ API')).toBeInTheDocument()
    expect(screen.getByText('tai-lieu-that.pdf')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Tài liệu thật/ })).toHaveAttribute('href', '/documents/doc-1')
  })

  it.each([false, undefined])('keeps the post visible without an attachment link when availability is %s', async (available) => {
    getFeedPosts.mockResolvedValueOnce({ result: { items: [{
      id: 'post-unavailable', author: 'Nguyễn An', authorInitial: 'N',
      content: 'Bài viết vẫn xem được', images: [{ id: 'image-1', imageUrl: '/photo.png' }],
      documents: [
        { id: 'hidden-document', title: 'Tài liệu đã ẩn', fileName: 'hidden.pdf', fileType: 'PDF', available },
        { id: 'public-document', title: 'Tài liệu công khai', fileType: 'PDF', available: true },
      ],
    }], hasNext: false } })

    renderFeed()

    expect(await screen.findByText('Bài viết vẫn xem được')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Ảnh đính kèm 1' })).toBeInTheDocument()
    const attachments = within(screen.getByRole('region', { name: 'Tài liệu đính kèm' }))
    expect(attachments.getByText('Tài liệu hiện không khả dụng')).toBeInTheDocument()
    expect(attachments.getByText('Tài liệu đã ẩn').closest('a')).toBeNull()
    expect(attachments.queryByRole('link', { name: /Tài liệu đã ẩn/ })).not.toBeInTheDocument()
    expect(attachments.getAllByRole('link')).toHaveLength(1)
    expect(attachments.getByRole('link', { name: /Tài liệu công khai/ })).toHaveAttribute('href', '/documents/public-document')
  })

  it('opens post options menu and submits a post report popup', async () => {
    getFeedPosts.mockResolvedValueOnce({
      result: {
        items: [{
          id: 'post-report-1',
          authorId: 'other-user',
          author: 'Lê Minh Khoa',
          authorInitial: 'L',
          content: 'Bài viết có dấu hiệu spam',
          audience: 'Công khai sinh viên',
          createdAt: '2026-11-29T08:00:00Z',
          reactions: 0,
          comments: 0,
          shares: 0,
          saves: 0,
          images: [],
          documents: [],
        }],
      },
    })
    submitReport.mockResolvedValueOnce({
      result: { id: 'rep-post-1', targetType: 'POST', targetId: 'post-report-1', status: 'PENDING' },
    })

    render(
      <MemoryRouter>
        <FeedPage authenticated currentUser={{ id: 'me-1', fullName: 'Nguyễn Văn An' }} />
      </MemoryRouter>,
    )

    await screen.findByText('Bài viết có dấu hiệu spam')
    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn bài viết' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Báo cáo bài viết' }))

    const dialog = await screen.findByRole('dialog', { name: 'Báo cáo bài viết' })
    fireEvent.click(within(dialog).getByLabelText(/Spam \/ quảng cáo/))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))

    expect(submitReport).toHaveBeenCalledWith({
      targetType: 'POST',
      targetId: 'post-report-1',
      reason: 'SPAM_OR_DUPLICATE',
      description: '',
    })
    expect(await screen.findByText('Đã gửi báo cáo bài viết. Cảm ơn bạn đã góp ý.')).toBeInTheDocument()
  })
})
