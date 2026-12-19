import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import PostCard from './PostCard'
import * as postApi from '../services/postApi'
import * as academicApi from '../services/academicApi'

vi.mock('../services/postApi', () => ({
  getPostLikes: vi.fn(),
  setPostLike: vi.fn(),
  setPostSave: vi.fn(),
  sharePost: vi.fn(),
  deleteMyPost: vi.fn(),
  getMyPostDetail: vi.fn(),
  updateMyPost: vi.fn(),
  submitMyPostForReview: vi.fn(),
  uploadPostImage: vi.fn(),
  getPostComments: vi.fn().mockResolvedValue({ result: { items: [], totalElements: 0, totalVisibleComments: 0 } }),
}))
vi.mock('../services/academicApi', () => ({
  getAcademicCatalog: vi.fn().mockResolvedValue({ result: [] }),
}))

const ownPost = {
  id: 'post-1',
  authorId: 'user-1',
  author: 'Nguyễn Minh Thiện',
  content: 'Nội dung ban đầu',
  visibility: 'PUBLIC',
  audience: 'Công khai sinh viên',
  createdAt: new Date().toISOString(),
  reactions: 0,
  comments: 0,
  shares: 0,
  saves: 0,
  images: [],
  documents: [],
}

describe('PostCard owner inline actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    postApi.getMyPostDetail.mockResolvedValue({
      result: {
        id: 'post-1',
        content: 'Nội dung ban đầu',
        visibility: 'PUBLIC',
        postStatus: 'PUBLISHED',
        images: [],
        documents: [],
      },
    })
    postApi.updateMyPost.mockResolvedValue({ result: { postId: 'post-1' } })
    postApi.submitMyPostForReview.mockResolvedValue({ result: { postId: 'post-1' } })
    postApi.deleteMyPost.mockResolvedValue({ message: 'Đã xóa bài viết.' })
    academicApi.getAcademicCatalog.mockResolvedValue({ result: [] })
  })

  it('shows Chỉnh sửa bài viết and Xóa bài viết without detail/manage links', () => {
    render(
      <MemoryRouter>
        <PostCard post={ownPost} authenticated currentUser={{ id: 'user-1', fullName: 'Nguyễn Minh Thiện' }} />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn bài viết' }))
    expect(screen.getByRole('menuitem', { name: 'Chỉnh sửa bài viết' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Xóa bài viết' })).toBeInTheDocument()
    expect(screen.queryByText('Mở chi tiết bài viết')).not.toBeInTheDocument()
    expect(screen.queryByText('Quản lý bài viết')).not.toBeInTheDocument()
  })

  it('opens confirmation modal and deletes own post', async () => {
    const onDeleted = vi.fn()
    const onNotify = vi.fn()
    render(
      <MemoryRouter>
        <PostCard
          post={ownPost}
          authenticated
          currentUser={{ id: 'user-1', fullName: 'Nguyễn Minh Thiện' }}
          onDeleted={onDeleted}
          onNotify={onNotify}
        />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn bài viết' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Xóa bài viết' }))

    expect(screen.getByRole('dialog', { name: 'Xóa bài viết?' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bài viết' }))

    await waitFor(() => expect(postApi.deleteMyPost).toHaveBeenCalledWith('post-1'))
    expect(onDeleted).toHaveBeenCalledWith('post-1')
    expect(onNotify).toHaveBeenCalledWith('Đã xóa bài viết.', false)
  })

  it('opens PostEditModal inline, updates content and submits for review', async () => {
    const onUpdated = vi.fn()
    render(
      <MemoryRouter>
        <PostCard
          post={ownPost}
          authenticated
          currentUser={{ id: 'user-1', fullName: 'Nguyễn Minh Thiện' }}
          onUpdated={onUpdated}
        />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn bài viết' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Chỉnh sửa bài viết' }))

    const textarea = await screen.findByPlaceholderText('Bạn đang thắc mắc hay muốn chia sẻ tài liệu gì?')
    expect(textarea).toHaveValue('Nội dung ban đầu')
    fireEvent.change(textarea, { target: { value: 'Nội dung đã chỉnh sửa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() => expect(postApi.updateMyPost).toHaveBeenCalledWith('post-1', {
      content: 'Nội dung đã chỉnh sửa',
      visibility: 'PUBLIC',
      images: [],
      documents: [],
    }))
    await waitFor(() => expect(postApi.submitMyPostForReview).toHaveBeenCalledWith('post-1'))
    expect(onUpdated).toHaveBeenCalledWith(expect.objectContaining({
      postId: 'post-1',
      visibility: 'PUBLIC',
      content: 'Nội dung đã chỉnh sửa',
    }))
  })
})
