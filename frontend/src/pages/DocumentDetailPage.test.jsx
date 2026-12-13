import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import HomePage from './HomePage'
import DocumentDetailPage from './DocumentDetailPage'
import * as library from '../services/libraryApi'
import * as quizApi from '../services/quizApi'
import * as reportApi from '../services/reportApi'

vi.mock('../services/libraryApi')
vi.mock('../services/quizApi')
vi.mock('../services/reportApi', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, submitReport: vi.fn() }
})

const document = {
  id: '7b1cc9ba-4c76-4f73-8c6e-7189a5b21514',
  title: 'Ôn tập Java',
  author: 'Nguyễn Văn A',
  fileType: 'PDF',
  fileName: 'java.pdf',
  fileSize: 4096,
  subjectName: 'Lập trình Java',
  subjectCode: 'JAVA101',
  createdAt: '2026-11-12T10:00:00',
  averageRating: 0,
  views: 1,
  downloads: 0,
}

const emptyRatings = { average: 0, total: 0, counts: [0, 0, 0, 0, 0, 0] }
const page = (items) => ({ result: { items, total: items.length, hasNext: false } })
const path = `/documents/${document.id}`

function open(initialPath, authenticated = false) {
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/documents/:id" element={<DocumentDetailPage authenticated={authenticated} />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  library.getPublishedDocuments.mockResolvedValue(page([document]))
  library.getPublishedDocument.mockResolvedValue({
    result: { document, ratings: emptyRatings, previewAvailable: false },
  })
  library.getDocumentComments.mockResolvedValue(page([]))
  library.getDocumentViewer.mockResolvedValue({
    result: { favorite: false, rating: null, isOwner: false, reported: false },
  })
  quizApi.getQuizzes.mockResolvedValue({
    result: { items: [], totalElements: 0, hasNext: false },
  })
})

it('opens an approved document from the public homepage and prompts guests to sign in to interact', async () => {
  open('/')
  fireEvent.click(await screen.findByRole('link', { name: document.title }))
  expect(await screen.findByRole('heading', { name: document.title })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Đăng nhập để bình luận' })).toHaveAttribute('href', '/login')
  expect(screen.getByRole('link', { name: 'Đăng nhập để đánh giá' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Đăng nhập để lưu' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Đăng nhập để tải về' })).toHaveAttribute('href', '/login')
  expect(screen.queryByRole('button', { name: /Tải về/ })).not.toBeInTheDocument()
  expect(library.downloadPublishedDocument).not.toHaveBeenCalled()
  expect(await screen.findByText('Chưa có bình luận.')).toBeInTheDocument()
  expect(library.getDocumentViewer).not.toHaveBeenCalled()
})

it('saves an explicit zero-star rating, favorites, and posts a comment for a signed-in reader', async () => {
  library.rateDocument.mockResolvedValue({
    result: { ...emptyRatings, total: 1, counts: [1, 0, 0, 0, 0, 0] },
  })
  library.setDocumentFavorite.mockResolvedValue({})
  library.postDocumentComment.mockImplementation(async () => {
    library.getDocumentComments.mockResolvedValue(page([
      { id: 'comment', author: 'Nguyễn Văn A', body: 'Dễ hiểu!', createdAt: document.createdAt },
    ]))
  })
  open(path, true)
  const favorite = await screen.findByRole('button', { name: 'Thêm vào yêu thích' })
  await waitFor(() => expect(favorite).toBeEnabled())

  fireEvent.click(screen.getByRole('radio', { name: '0 sao' }))
  fireEvent.click(screen.getByRole('button', { name: 'Gửi đánh giá' }))
  expect(await screen.findByText('Đã lưu đánh giá của bạn.')).toBeInTheDocument()
  expect(library.rateDocument).toHaveBeenCalledWith(document.id, 0)

  fireEvent.click(favorite)
  expect(await screen.findByRole('button', { name: 'Đã yêu thích' })).toHaveAttribute('aria-pressed', 'true')
  expect(library.setDocumentFavorite).toHaveBeenCalledWith(document.id, true)

  fireEvent.change(screen.getByLabelText('Bình luận của bạn'), { target: { value: 'Dễ hiểu!' } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
  expect(await screen.findByText('Dễ hiểu!')).toBeInTheDocument()
  expect(library.postDocumentComment).toHaveBeenCalledWith(document.id, 'Dễ hiểu!', undefined)
})

it('posts a reply in its thread and toggles its like', async () => {
  const root = { id: 'root', author: document.author, body: 'Bạn có đáp án không?', createdAt: document.createdAt }
  const reply = { id: 'reply', author: document.author, body: 'Có trong trang cuối.', createdAt: document.createdAt }
  library.getDocumentComments.mockImplementation(async (_id, _page, { parentId }) =>
    page(parentId ? [reply] : [root]))
  library.postDocumentComment.mockResolvedValue({ result: reply })
  library.setDocumentCommentLike
    .mockResolvedValueOnce({ result: { liked: true, likeCount: 1 } })
    .mockResolvedValueOnce({ result: { liked: false, likeCount: 0 } })
  open(path, true)

  fireEvent.click(await screen.findByRole('button', { name: 'Trả lời' }))
  fireEvent.change(screen.getByLabelText('Nội dung trả lời'), { target: { value: reply.body } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi trả lời' }))
  const replyBody = await screen.findByText(reply.body, { selector: 'p' })
  expect(library.postDocumentComment).toHaveBeenCalledWith(document.id, reply.body, root.id)
  const replyLike = within(replyBody.closest('li')).getByRole('button', { name: /Thích/ })
  fireEvent.click(replyLike)
  expect(library.setDocumentCommentLike).toHaveBeenNthCalledWith(1, document.id, reply.id, true)
  await waitFor(() => expect(replyLike).toHaveAttribute('aria-pressed', 'true'))
  expect(replyLike).toHaveTextContent('Đã thích (1)')
  fireEvent.click(replyLike)
  await waitFor(() => expect(replyLike).toHaveAttribute('aria-pressed', 'false'))
  expect(library.setDocumentCommentLike).toHaveBeenNthCalledWith(2, document.id, reply.id, false)
})

it('shows the uploader and related documents with links, without a status in document information', async () => {
  const related = { ...document, id: 'related-java', title: 'Bài tập Java có lời giải' }
  library.getPublishedDocument.mockResolvedValue({
    result: {
      document, ratings: emptyRatings, previewAvailable: false,
      uploader: {
        name: document.author, majorName: 'Kỹ thuật phần mềm', bio: 'Cùng chia sẻ kiến thức Java.',
        publishedDocuments: 12, joinedAt: document.createdAt,
      },
      relatedDocuments: [related],
    },
  })
  open(path)
  const uploader = await screen.findByRole('region', { name: 'Thông tin người đăng' })
  expect(within(uploader).getByText(document.author)).toBeInTheDocument()
  expect(within(uploader).getByText('Kỹ thuật phần mềm')).toBeInTheDocument()
  expect(within(uploader).getByText('Cùng chia sẻ kiến thức Java.')).toBeInTheDocument()
  expect(within(uploader).getByText('12')).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Thông tin tài liệu' })).queryByText('Trạng thái')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Bài tập Java có lời giải/ })).toHaveAttribute('href', '/documents/related-java')
})

it('shows action feedback in a dismissible popup and keeps the favorite unchanged on failure', async () => {
  library.setDocumentFavorite.mockRejectedValue(new Error('Không thể lưu yêu thích.'))
  open(path, true)
  const favorite = await screen.findByRole('button', { name: 'Thêm vào yêu thích' })
  await waitFor(() => expect(favorite).toBeEnabled())
  fireEvent.click(favorite)
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Không thể lưu yêu thích.')
  expect(alert.parentElement).toBe(window.document.body)
  expect(favorite).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(within(alert).getByRole('button', { name: 'Đóng thông báo' }))
  expect(screen.queryByText('Không thể lưu yêu thích.')).not.toBeInTheDocument()
})

it('keeps a failed comment draft and reports the error in a popup', async () => {
  library.postDocumentComment.mockRejectedValue(new Error('Không thể gửi bình luận.'))
  open(path, true)
  const input = await screen.findByLabelText('Bình luận của bạn')
  fireEvent.change(input, { target: { value: 'Giữ lại nội dung này' } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể gửi bình luận.')
  expect(input).toHaveValue('Giữ lại nội dung này')
})

it('lets a signed-in reader download the original file', async () => {
  library.downloadPublishedDocument.mockResolvedValue(undefined)
  open(path, true)
  fireEvent.click(await screen.findByRole('button', { name: /Tải về/ }))
  expect(await screen.findByText('Đã tải tài liệu thành công.')).toBeInTheDocument()
  expect(library.downloadPublishedDocument).toHaveBeenCalledWith(document.id, document.fileName)
  expect(screen.getByText('1 lượt tải')).toBeInTheDocument()
})

it('opens a popup to report the document and updates reported state', async () => {
  reportApi.submitReport.mockResolvedValue({
    result: { id: 'rep-1', targetType: 'DOCUMENT', targetId: document.id, status: 'PENDING' },
  })
  open(path, true)
  const reportBtn = await screen.findByRole('button', { name: 'Báo cáo tài liệu' })
  fireEvent.click(reportBtn)

  const dialog = await screen.findByRole('dialog', { name: 'Báo cáo tài liệu' })
  fireEvent.change(within(dialog).getByLabelText(/Mô tả chi tiết/), {
    target: { value: 'Sai đáp án câu 2.' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))

  await waitFor(() =>
    expect(reportApi.submitReport).toHaveBeenCalledWith({
      targetType: 'DOCUMENT',
      targetId: document.id,
      reason: 'INCORRECT_INFORMATION',
      description: 'Sai đáp án câu 2.',
    }),
  )
  expect(await screen.findByText('Đã gửi báo cáo tài liệu. Cảm ơn bạn đã góp ý.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Đã báo cáo tài liệu' })).toBeDisabled()
})

it('hides report button for owner and lets readers report non-owner comments', async () => {
  library.getDocumentViewer.mockResolvedValue({
    result: { favorite: false, rating: null, isOwner: true, reported: false },
  })
  library.getDocumentComments.mockResolvedValue(page([
    { id: 'c1', author: 'Sinh viên B', body: 'Bình luận spam', createdAt: document.createdAt, isOwner: false, reported: false },
    { id: 'c2', author: 'Tôi', body: 'Bình luận của tôi', createdAt: document.createdAt, isOwner: true, reported: false },
  ]))
  reportApi.submitReport.mockResolvedValue({
    result: { id: 'rep-c1', targetType: 'COMMENT', targetId: 'c1', status: 'PENDING' },
  })
  open(path, true)

  expect(await screen.findByText('Bình luận spam')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Báo cáo tài liệu' })).not.toBeInTheDocument()
  const reportButtons = screen.getAllByRole('button', { name: 'Báo cáo' })
  expect(reportButtons).toHaveLength(1)

  fireEvent.click(reportButtons[0])
  const dialog = await screen.findByRole('dialog', { name: 'Báo cáo bình luận' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))

  await waitFor(() =>
    expect(reportApi.submitReport).toHaveBeenCalledWith({
      targetType: 'COMMENT',
      targetId: 'c1',
      reason: 'INAPPROPRIATE_CONTENT',
      description: '',
    }),
  )
  expect(await screen.findByRole('button', { name: 'Đã báo cáo' })).toBeDisabled()
})

it('supports recursive multi-level nested replies on document comments', async () => {
  const root = { id: 'c0', authorId: 'u0', author: 'Nguyễn Văn A', body: 'Câu hỏi gốc', createdAt: document.createdAt, replyCount: 1 }
  const reply1 = { id: 'c1', authorId: 'u1', author: 'Trần Văn B', replyToAuthor: 'Nguyễn Văn A', body: 'Trả lời cấp 1', createdAt: document.createdAt, replyCount: 1 }
  const reply2 = { id: 'c2', authorId: 'u2', author: 'Lê Thị C', replyToAuthor: 'Trần Văn B', body: 'Trả lời cấp 2 lồng sâu', createdAt: document.createdAt, replyCount: 0 }

  library.getDocumentComments.mockImplementation(async (_id, _page, { parentId }) => {
    if (!parentId) return page([root])
    if (parentId === 'c0') return page([reply1])
    if (parentId === 'c1') return page([reply2])
    return page([])
  })
  library.postDocumentComment.mockResolvedValue({ result: reply2 })

  open(path, true)

  expect(await screen.findByText('Câu hỏi gốc')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Xem 1 trả lời' }))
  const reply1Body = await screen.findByText('Trả lời cấp 1')

  const reply1Thread = reply1Body.closest('li')
  fireEvent.click(within(reply1Thread).getByRole('button', { name: 'Trả lời' }))
  fireEvent.change(within(reply1Thread).getByLabelText('Nội dung trả lời'), {
    target: { value: 'Trả lời cấp 2 lồng sâu' },
  })
  fireEvent.click(within(reply1Thread).getByRole('button', { name: 'Gửi trả lời' }))

  await waitFor(() =>
    expect(library.postDocumentComment).toHaveBeenCalledWith(document.id, 'Trả lời cấp 2 lồng sâu', 'c1'),
  )
  expect(await screen.findByText('Trả lời cấp 2 lồng sâu')).toBeInTheDocument()
})
