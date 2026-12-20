import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PostEditModal from './PostEditModal'
import Toast, { useToast } from './Toast'
import { deleteMyPost, getMyPosts, submitMyPostForReview } from '../services/postApi'
import '../styles/my-posts.css'

const MY_POST_PAGE_SIZE = 9

function PanelIcon({ name, size = 16 }) {
  const paths = {
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
    post: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h5M8 17h8" /></>,
    check: <path d="m5 12 4.5 4.5L19 7" />,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    info: <><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
    grid: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
    paperclip: <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
    like: <path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z" />,
    comment: <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" />,
    more: <><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
  }
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function getMyPostStatus(post) {
  if (post.visibility === 'PRIVATE' && post.versionStatus === 'APPROVED') return { key: 'private', tone: 'private', label: 'Riêng tư' }
  if (post.versionStatus === 'REJECTED') return { key: 'rejected', tone: 'rejected', label: 'Bị từ chối', reason: post.rejectionReason }
  if (post.versionStatus === 'PENDING') return { key: 'pending', tone: 'pending', label: 'Chờ duyệt' }
  if (post.postStatus === 'PUBLISHED' && post.versionStatus === 'APPROVED') return { key: 'published', tone: 'published', label: 'Đã đăng' }
  if (post.postStatus === 'HIDDEN') return { key: 'hidden', tone: 'hidden', label: 'Đã ẩn' }
  return { key: 'draft', tone: 'draft', label: 'Bản nháp' }
}

function formatProfilePostDate(value) {
  if (!value) return 'Chưa xác định'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Chưa xác định'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

export default function MyPostsPanel({
  currentUser = null,
  refreshKey = 0,
  onCreatePost,
  onNotify,
}) {
  const navigate = useNavigate()
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('newest')
  const [view, setView] = useState('grid')
  const [page, setPage] = useState(0)
  const [openMenuId, setOpenMenuId] = useState(null)
  const [editingPostId, setEditingPostId] = useState(null)
  const [deletingPost, setDeletingPost] = useState(null)
  const [deletePending, setDeletePending] = useState(false)
  const [resubmitPendingId, setResubmitPendingId] = useState(null)
  const menuContainerRef = useRef(null)
  const { toast, notify: internalNotify, dismiss } = useToast()
  const notify = onNotify || internalNotify

  const loadPosts = useCallback(async () => {
    setLoading(true)
    try {
      const response = await getMyPosts(0, 50)
      setPosts(response.result?.items || [])
      setError('')
    } catch (requestError) {
      setError(requestError.message || 'Không thể tải danh sách bài viết.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPosts()
  }, [loadPosts, refreshKey])

  useEffect(() => {
    if (!openMenuId) return undefined
    const handleOutside = (event) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target)) {
        setOpenMenuId(null)
      }
    }
    const handleKey = (event) => {
      if (event.key === 'Escape') setOpenMenuId(null)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleKey)
    }
  }, [openMenuId])

  const visiblePosts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('vi')
    return posts
      .filter((post) => filter === 'all' || getMyPostStatus(post).key === filter)
      .filter((post) => !normalizedQuery || (post.content || '').toLocaleLowerCase('vi').includes(normalizedQuery))
      .sort((left, right) => sort === 'oldest'
        ? new Date(left.createdAt) - new Date(right.createdAt)
        : new Date(right.createdAt) - new Date(left.createdAt))
  }, [filter, posts, query, sort])

  const countFor = (key) => key === 'all' ? posts.length : posts.filter((post) => getMyPostStatus(post).key === key).length
  const totalPages = Math.max(1, Math.ceil(visiblePosts.length / MY_POST_PAGE_SIZE))
  const pagedPosts = visiblePosts.slice(page * MY_POST_PAGE_SIZE, (page + 1) * MY_POST_PAGE_SIZE)
  const pageStart = visiblePosts.length === 0 ? 0 : page * MY_POST_PAGE_SIZE + 1
  const pageEnd = Math.min((page + 1) * MY_POST_PAGE_SIZE, visiblePosts.length)

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages - 1))
  }, [totalPages])

  const changeFilter = (nextFilter) => {
    setFilter(nextFilter)
    setPage(0)
  }

  const changeQuery = (nextQuery) => {
    setQuery(nextQuery)
    setPage(0)
  }

  const handleResubmit = async (post) => {
    setOpenMenuId(null)
    setResubmitPendingId(post.id)
    try {
      await submitMyPostForReview(post.id)
      notify('Đã gửi lại bài viết để kiểm duyệt.', false)
      await loadPosts()
    } catch (err) {
      notify(err.message || 'Không thể gửi duyệt lại bài viết.', true)
    } finally {
      setResubmitPendingId(null)
    }
  }

  const confirmDelete = async () => {
    if (!deletingPost || deletePending) return
    setDeletePending(true)
    try {
      await deleteMyPost(deletingPost.id)
      setPosts((prev) => prev.filter((item) => item.id !== deletingPost.id))
      setDeletingPost(null)
      notify('Đã xóa bài viết.', false)
    } catch (err) {
      notify(err.message || 'Không thể xóa bài viết.', true)
    } finally {
      setDeletePending(false)
    }
  }

  return (
    <div className="my-posts-workspace">
      <section className="my-posts-heading">
        <div>
          <h1>Quản lý bài viết</h1>
          <p>Quản lý bài viết đã đăng, chỉnh sửa nhanh và theo dõi trạng thái kiểm duyệt.</p>
        </div>
        <button
          type="button"
          className="my-posts-create"
          onClick={() => (onCreatePost ? onCreatePost() : navigate('/feed'))}
        >
          <PanelIcon name="edit" size={16} /> Tạo bài viết
        </button>
      </section>

      <section className="my-post-stats" aria-label="Thống kê bài viết">
        <article><span className="my-post-stat-icon my-post-stat-icon--blue"><PanelIcon name="post" size={20} /></span><div><small>Tổng bài viết</small><strong className="tabular-nums">{posts.length}</strong></div></article>
        <article><span className="my-post-stat-icon my-post-stat-icon--green"><PanelIcon name="check" size={20} /></span><div><small>Đã đăng</small><strong className="tabular-nums">{countFor('published')}</strong></div></article>
        <article><span className="my-post-stat-icon my-post-stat-icon--amber"><PanelIcon name="calendar" size={20} /></span><div><small>Chờ duyệt</small><strong className="tabular-nums">{countFor('pending')}</strong></div></article>
        <article><span className="my-post-stat-icon my-post-stat-icon--red"><PanelIcon name="info" size={20} /></span><div><small>Bị từ chối</small><strong className="tabular-nums">{countFor('rejected')}</strong></div></article>
      </section>

      <section className="my-posts-panel" aria-labelledby="my-posts-title">
        <h2 className="sr-only" id="my-posts-title">Danh sách bài viết</h2>
        <div className="my-posts-toolbar">
          <div className="my-post-tabs" role="tablist" aria-label="Lọc bài viết">
            {[['all', 'Tất cả'], ['published', 'Đã đăng'], ['pending', 'Chờ duyệt'], ['rejected', 'Bị từ chối']].map(([key, label]) => (
              <button
                aria-selected={filter === key}
                className={filter === key ? 'is-active' : ''}
                key={key}
                onClick={() => changeFilter(key)}
                role="tab"
                type="button"
              >
                <span>{label}</span>
                <b className="tabular-nums">{countFor(key)}</b>
              </button>
            ))}
          </div>
          <div className="my-post-controls">
            <label className="my-post-search">
              <PanelIcon name="search" size={16} />
              <span className="sr-only">Tìm bài viết</span>
              <input
                onChange={(event) => changeQuery(event.target.value)}
                placeholder="Tìm bài viết đã tạo..."
                type="search"
                value={query}
              />
            </label>
            <select
              aria-label="Sắp xếp bài viết"
              onChange={(event) => { setSort(event.target.value); setPage(0) }}
              value={sort}
            >
              <option value="newest">Mới nhất</option>
              <option value="oldest">Cũ nhất</option>
            </select>
            <button
              aria-label={view === 'grid' ? 'Chuyển sang danh sách' : 'Chuyển sang lưới'}
              className="my-post-view-toggle"
              onClick={() => setView(view === 'grid' ? 'list' : 'grid')}
              type="button"
            >
              <PanelIcon name="grid" size={17} />
            </button>
          </div>
        </div>

        {loading && <div className="my-post-empty" role="status">Đang tải bài viết…</div>}
        {!loading && error && (
          <div className="my-post-empty my-post-empty--error" role="alert">
            <p>{error}</p>
            <button type="button" className="social-btn social-btn--secondary" onClick={loadPosts}>
              Thử lại
            </button>
          </div>
        )}
        {!loading && !error && pagedPosts.length > 0 && (
          <div className={`my-post-grid ${view === 'list' ? 'my-post-grid--list' : ''}`}>
            {pagedPosts.map((post) => {
              const status = getMyPostStatus(post)
              const content = post.content?.trim() || 'Bài viết có tệp đính kèm.'
              const canResubmit = (post.versionStatus === 'DRAFT' || post.versionStatus === 'REJECTED') && post.visibility !== 'PRIVATE'
              const isMenuOpen = openMenuId === post.id
              return (
                <article
                  className={`my-post-card my-post-card--${status.tone}`}
                  key={post.id}
                >
                  <header>
                    <div>
                      <span className={`my-post-status my-post-status--${status.tone}`}>{status.label}</span>
                      <span className="my-post-attachments">{(post.imageCount || 0) + (post.documentCount || 0)} tệp</span>
                    </div>
                    <div
                      className="feed-post__menu-wrap my-post-card__menu-wrap"
                      ref={isMenuOpen ? menuContainerRef : null}
                    >
                      <button
                        type="button"
                        className="feed-icon-button my-post-card__menu-btn"
                        aria-label="Tùy chọn bài viết"
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        onClick={() => setOpenMenuId((current) => (current === post.id ? null : post.id))}
                      >
                        <PanelIcon name="more" size={18} />
                      </button>
                      {isMenuOpen && (
                        <div className="feed-post__menu" role="menu">
                          <button
                            type="button"
                            className="feed-post__menu-item"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null)
                              setEditingPostId(post.id)
                            }}
                          >
                            <PanelIcon name="edit" size={15} />
                            <span>Chỉnh sửa bài viết</span>
                          </button>
                          {canResubmit && (
                            <button
                              type="button"
                              className="feed-post__menu-item"
                              role="menuitem"
                              disabled={resubmitPendingId === post.id}
                              onClick={() => handleResubmit(post)}
                            >
                              <PanelIcon name="send" size={15} />
                              <span>{resubmitPendingId === post.id ? 'Đang gửi…' : 'Gửi duyệt lại'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="feed-post__menu-item is-danger"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null)
                              setDeletingPost(post)
                            }}
                          >
                            <PanelIcon name="trash" size={15} />
                            <span>Xóa bài viết</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </header>
                  <p className="my-post-meta">
                    <PanelIcon name="calendar" size={13} /> Đăng lúc: {formatProfilePostDate(post.createdAt)}
                  </p>
                  <h2>{content}</h2>
                  {status.reason && (
                    <p className="my-post-card__rejection" role="note">
                      <strong>Lý do từ chối:</strong> {status.reason}
                    </p>
                  )}
                  <footer>
                    <div className="my-post-metrics tabular-nums">
                      <span title="Ảnh đính kèm"><PanelIcon name="image" size={14} /> {post.imageCount || 0}</span>
                      <span title="Tài liệu đính kèm"><PanelIcon name="paperclip" size={14} /> {post.documentCount || 0}</span>
                      <span title="Lượt thích"><PanelIcon name="like" size={14} /> {post.reactions || 0}</span>
                      <span title="Bình luận"><PanelIcon name="comment" size={14} /> {post.comments || 0}</span>
                    </div>
                  </footer>
                </article>
              )
            })}
          </div>
        )}
        {!loading && !error && pagedPosts.length === 0 && (
          <div className="my-post-empty">Bạn chưa có bài viết trong mục này.</div>
        )}
        <footer className="my-post-pagination">
          <span>Hiển thị <strong>{pageStart} - {pageEnd}</strong> trong tổng số <strong>{visiblePosts.length}</strong> bài viết</span>
          <nav aria-label="Phân trang">
            <button aria-label="Trang trước" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))} type="button">‹</button>
            {Array.from({ length: totalPages }, (_, index) => index).slice(0, 5).map((index) => (
              <button aria-current={page === index ? 'page' : undefined} key={index} onClick={() => setPage(index)} type="button">{index + 1}</button>
            ))}
            <button aria-label="Trang sau" disabled={page >= totalPages - 1} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))} type="button">›</button>
          </nav>
        </footer>
      </section>

      <PostEditModal
        open={Boolean(editingPostId)}
        postId={editingPostId}
        currentUser={currentUser}
        onClose={() => setEditingPostId(null)}
        onSaved={() => { loadPosts() }}
        onNotify={notify}
      />

      {deletingPost && (
        <div
          className="social-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deletePending) setDeletingPost(null)
          }}
        >
          <section
            className="social-modal post-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-post-confirm-title"
          >
            <header className="social-modal__head">
              <h2 id="delete-post-confirm-title">Xóa bài viết?</h2>
              <button
                type="button"
                aria-label="Đóng"
                disabled={deletePending}
                onClick={() => setDeletingPost(null)}
              >
                <PanelIcon name="close" size={18} />
              </button>
            </header>
            <div className="social-modal__body">
              <p className="social-modal__desc">
                Bài viết sẽ bị xóa khỏi bảng tin và không thể khôi phục.
              </p>
              <div className="social-modal__actions">
                <button
                  type="button"
                  className="social-btn social-btn--secondary"
                  disabled={deletePending}
                  onClick={() => setDeletingPost(null)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="social-btn social-btn--danger"
                  disabled={deletePending}
                  onClick={confirmDelete}
                >
                  {deletePending ? 'Đang xóa…' : 'Xóa bài viết'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {!onNotify && <Toast toast={toast} onDismiss={dismiss} />}
    </div>
  )
}
