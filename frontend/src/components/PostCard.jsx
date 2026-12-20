import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import UserAvatar from './UserAvatar'
import PostComments from './PostComments'
import FriendActionButtons from './FriendActionButtons'
import PostEditModal from './PostEditModal'
import { deleteMyPost, getPostLikes, setPostLike, setPostSave, sharePost } from '../services/postApi'

function PostCardIcon({ name, size = 18 }) {
  const filledIcons = new Set(['likeFilled', 'bookmarkFilled'])
  const paths = {
    globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 0 20M12 2a15.3 15.3 0 0 0 0 20" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    more: <><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>,
    like: <path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z" />,
    likeFilled: <path d="M7 10v12H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3Zm2 12V10l3.7-7.4A1.5 1.5 0 0 1 15.5 3.3L14.5 9h5.3a2.2 2.2 0 0 1 2.1 2.8l-2.1 8A2.2 2.2 0 0 1 17.7 22H9Z" />,
    comment: <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" />,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.59 13.51 6.83 3.98M15.41 6.51 8.59 10.49" /></>,
    bookmark: <path d="M6 3h12v18l-6-4-6 4Z" />,
    bookmarkFilled: <path d="M6 3h12v18l-6-4-6 4V3Z" />,
    paperclip: <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
    question: <><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 1 1 5.83 1c0 2-3 2-3 4M12 18h.01" /></>,
    post: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h5M8 17h8" /></>,
    flag: <><path d="M4 21V4" /><path d="M4 4h12l-1.5 4L16 12H4" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6" /></>,
    close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    chevronLeft: <path d="m15 18-6-6 6-6" />,
  }
  const isFilled = filledIcons.has(name)
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={isFilled ? 'currentColor' : 'none'}
      stroke={isFilled ? 'none' : 'currentColor'}
      strokeWidth={isFilled ? undefined : '2'}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function formatFileSize(size) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function getDocumentType(document) {
  const rawType = document.fileType || document.fileName?.split('.').pop() || 'FILE'
  return String(rawType).replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 5) || 'FILE'
}

function formatPostTime(value) {
  if (!value) return 'Vừa đăng'
  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp)) return 'Vừa đăng'
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000))
  if (minutes < 1) return 'Vừa đăng'
  if (minutes < 60) return `${minutes} phút trước`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.floor(hours / 24)
  return days < 7
    ? `${days} ngày trước`
    : new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(timestamp)
}

export default function PostCard({
  post,
  authenticated = false,
  currentUser = null,
  reported = false,
  onReport,
  onNotify,
  onUnsaved,
  onUpdated,
  onDeleted,
  defaultShowComments = false,
}) {
  const [liked, setLiked] = useState(Boolean(post.likedByMe))
  const [saved, setSaved] = useState(Boolean(post.savedByMe))
  const [reactionCount, setReactionCount] = useState(post.reactions ?? 0)
  const [commentCount, setCommentCount] = useState(post.comments ?? 0)
  const [shareCount, setShareCount] = useState(post.shares ?? 0)
  const [saveCount, setSaveCount] = useState(post.saves ?? 0)
  const [likePending, setLikePending] = useState(false)
  const [savePending, setSavePending] = useState(false)
  const [showComments, setShowComments] = useState(defaultShowComments)
  const [lightboxIndex, setLightboxIndex] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [likesModalOpen, setLikesModalOpen] = useState(false)
  const [likesUsers, setLikesUsers] = useState([])
  const [likesLoading, setLikesLoading] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deletePending, setDeletePending] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    setLiked(Boolean(post.likedByMe))
    setSaved(Boolean(post.savedByMe))
    setReactionCount(post.reactions ?? 0)
    setCommentCount(post.comments ?? 0)
    setShareCount(post.shares ?? 0)
    setSaveCount(post.saves ?? 0)
  }, [post])

  const authorName = post.author || 'Thành viên EduShare'
  const images = post.images || []
  const documents = post.documents || []
  const visibleImages = images.slice(0, 5)
  const extraImages = images.length - visibleImages.length
  const isOwner = Boolean(currentUser?.id && post.authorId && currentUser.id === post.authorId)
  const isReported = reported || Boolean(post.reportedByMe)
  const hasMenuActions = isOwner || Boolean(authenticated && onReport)

  const handleConfirmDelete = async () => {
    if (deletePending) return
    setDeletePending(true)
    try {
      await deleteMyPost(post.id)
      setDeleteConfirmOpen(false)
      onNotify?.('Đã xóa bài viết.', false)
      onDeleted?.(post.id)
    } catch (error) {
      onNotify?.(error.message || 'Không thể xóa bài viết.', true)
    } finally {
      setDeletePending(false)
    }
  }

  useEffect(() => {
    if (lightboxIndex === null) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setLightboxIndex(null)
      if (event.key === 'ArrowRight' && images.length > 1) {
        setLightboxIndex((index) => (index + 1) % images.length)
      }
      if (event.key === 'ArrowLeft' && images.length > 1) {
        setLightboxIndex((index) => (index - 1 + images.length) % images.length)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [images.length, lightboxIndex])

  useEffect(() => {
    if (!menuOpen) return undefined
    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  const handleToggleLike = async () => {
    if (!authenticated) {
      onNotify?.('Vui lòng đăng nhập để thích bài viết.', true)
      return
    }
    if (likePending) return
    setLikePending(true)
    const targetLiked = !liked
    try {
      const response = await setPostLike(post.id, targetLiked)
      setLiked(response.result?.active ?? targetLiked)
      setReactionCount(response.result?.count ?? Math.max(0, reactionCount + (targetLiked ? 1 : -1)))
    } catch (error) {
      onNotify?.(error.message || 'Không thể cập nhật lượt thích.', true)
    } finally {
      setLikePending(false)
    }
  }

  const handleToggleSave = async () => {
    if (!authenticated) {
      onNotify?.('Vui lòng đăng nhập để lưu bài viết.', true)
      return
    }
    if (savePending) return
    setSavePending(true)
    const targetSaved = !saved
    try {
      const response = await setPostSave(post.id, targetSaved)
      setSaved(response.result?.active ?? targetSaved)
      setSaveCount(response.result?.count ?? Math.max(0, saveCount + (targetSaved ? 1 : -1)))
      if (!targetSaved) {
        onUnsaved?.(post.id)
      }
      onNotify?.(targetSaved ? 'Đã lưu bài viết.' : 'Đã bỏ lưu bài viết.')
    } catch (error) {
      onNotify?.(error.message || 'Không thể cập nhật lưu bài viết.', true)
    } finally {
      setSavePending(false)
    }
  }

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/posts/${post.id}`
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl)
      }
    } catch {
      // Clipboard may be blocked in restricted browser contexts.
    }
    if (authenticated) {
      try {
        const response = await sharePost(post.id)
        if (response.result?.count != null) {
          setShareCount(response.result.count)
        }
      } catch {
        // Non-blocking: clipboard link already copied.
      }
    }
    onNotify?.('Đã sao chép liên kết bài viết.')
  }

  const openLikesModal = async () => {
    if (!authenticated || reactionCount === 0) return
    setLikesModalOpen(true)
    setLikesLoading(true)
    try {
      const response = await getPostLikes(post.id, 0, 30)
      setLikesUsers(response.result?.items || [])
    } catch (error) {
      onNotify?.(error.message || 'Không thể tải danh sách lượt thích.', true)
    } finally {
      setLikesLoading(false)
    }
  }

  const profileHref = post.authorId ? `/users/${post.authorId}` : '/feed'
  const subjectLabel = post.subjectName || post.subject

  return (
    <article className="feed-post">
      <header className="feed-post__header">
        {post.authorId ? (
          <Link to={profileHref} className="feed-post__author-avatar">
            <UserAvatar name={authorName} avatarUrl={post.authorAvatarUrl} />
          </Link>
        ) : (
          <UserAvatar name={authorName} avatarUrl={post.authorAvatarUrl} />
        )}
        <div className="feed-post__author">
          <div className="feed-post__author-row">
            {post.authorId ? (
              <Link className="feed-post__author-link" to={profileHref}>
                <strong>{authorName}</strong>
              </Link>
            ) : (
              <strong>{authorName}</strong>
            )}
            {subjectLabel && (
              <>
                <span className="feed-post__subject-sep" aria-hidden="true">▸</span>
                <Link className="feed-post__subject-tag" to={post.subjectId ? `/subjects/${post.subjectId}` : '/subjects'}>
                  {subjectLabel}
                </Link>
              </>
            )}
          </div>
          <div className="feed-post__submeta">
            <Link className="feed-post__time-link" to={`/posts/${post.id}`}>
              <time className="feed-post__time">{formatPostTime(post.createdAt)}</time>
            </Link>
            <span className="feed-post__dot" aria-hidden="true">·</span>
            <span className="feed-post__audience">
              <PostCardIcon name={post.visibility === 'FRIENDS' ? 'users' : 'globe'} size={12} />{' '}
              {post.audience || 'Công khai sinh viên'}
            </span>
          </div>
        </div>
        {hasMenuActions && (
          <div className="feed-post__menu-wrap" ref={menuRef}>
            <button
              className="feed-icon-button"
              type="button"
              aria-label="Tùy chọn bài viết"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <PostCardIcon name="more" />
            </button>
            {menuOpen && (
              <div className="feed-post__menu" role="menu">
                {isOwner ? (
                  <>
                    <button
                      type="button"
                      className="feed-post__menu-item"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        setEditModalOpen(true)
                      }}
                    >
                      <PostCardIcon name="edit" size={15} />
                      <span>Chỉnh sửa bài viết</span>
                    </button>
                    <button
                      type="button"
                      className="feed-post__menu-item is-danger"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        setDeleteConfirmOpen(true)
                      }}
                    >
                      <PostCardIcon name="trash" size={15} />
                      <span>Xóa bài viết</span>
                    </button>
                  </>
                ) : (
                  authenticated && onReport && (
                    <button
                      type="button"
                      className="feed-post__menu-item is-danger"
                      role="menuitem"
                      disabled={isReported}
                      onClick={() => {
                        setMenuOpen(false)
                        onReport(post)
                      }}
                    >
                      <PostCardIcon name="flag" size={15} />
                      <span>{isReported ? 'Đã báo cáo bài viết' : 'Báo cáo bài viết'}</span>
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {(post.content || post.question) && (
        <div className="feed-post__copy">
          {post.content && <p>{post.content}</p>}
          {post.question && (
            <div className="feed-question">
              <PostCardIcon name="question" />
              <span>
                <small>Câu hỏi thảo luận</small>
                <strong>{post.question}</strong>
              </span>
            </div>
          )}
        </div>
      )}

      {visibleImages.length > 0 && (
        <div className={`feed-post-images feed-post-images--${visibleImages.length}`}>
          {visibleImages.map((image, index) => (
            <button
              key={image.id || image.imageUrl || index}
              type="button"
              className="feed-post-images__tile"
              onClick={() => setLightboxIndex(index)}
              aria-label={`Xem ảnh ${index + 1} / ${images.length}`}
            >
              <img src={image.imageUrl} alt={`Ảnh đính kèm ${index + 1}`} loading="lazy" />
              {extraImages > 0 && index === visibleImages.length - 1 && (
                <span className="feed-post-images__more">+{extraImages}</span>
              )}
            </button>
          ))}
        </div>
      )}

      {documents.length > 0 && (
        <section className="feed-post-uploads" aria-label="Tài liệu đính kèm">
          {documents.length > 1 && (
            <header>
              <PostCardIcon name="paperclip" size={16} />
              {documents.length} tài liệu đính kèm
            </header>
          )}
          {documents.map((document) => {
            const fileType = getDocumentType(document)
            const title = document.title || document.fileName || 'Tài liệu học tập'
            const fileName = document.fileName !== title && document.fileName
            const size = document.fileSize != null && Number.isFinite(Number(document.fileSize))
              ? formatFileSize(Number(document.fileSize)) : null
            const subject = document.subjectCode || document.subjectName
            const available = document.available === true
            const Attachment = available ? Link : 'div'
            return (
              <Attachment
                className={`feed-document-link${available ? '' : ' feed-document-link--unavailable'}`}
                key={document.id}
                to={available ? `/documents/${document.id}` : undefined}
              >
                <span className={`feed-document-link__type feed-document-link__type--${fileType.toLowerCase()}`}>
                  <span>{fileType}</span>
                </span>
                <span className="feed-document-link__body">
                  <b title={title}>{title}</b>
                  {available ? (
                    <small>
                      {fileName && <span title={fileName}>{fileName}</span>}
                      {size && <span className="feed-document-link__size">{size}</span>}
                      {subject && <span title={subject}>{subject}</span>}
                    </small>
                  ) : <em>Tài liệu hiện không khả dụng</em>}
                </span>
                {available && (
                  <span className="feed-document-link__open">
                    <span>Mở tài liệu</span>
                    <PostCardIcon name="chevron" size={16} />
                  </span>
                )}
              </Attachment>
            )
          })}
        </section>
      )}

      <div className="feed-post__stats">
        <button
          type="button"
          className="feed-post__reactions feed-post__stat-btn"
          disabled={!authenticated || reactionCount === 0}
          onClick={openLikesModal}
        >
          <span className="feed-post__like-badge" aria-hidden="true">
            <PostCardIcon name="likeFilled" size={11} />
          </span>{' '}
          {reactionCount} lượt thích
        </button>
        <span className="feed-post__counts">
          <button
            type="button"
            className="feed-post__stat-btn"
            onClick={() => setShowComments((value) => !value)}
          >
            {commentCount} bình luận
          </button>
          <span aria-hidden="true">·</span>
          <span>{shareCount} lượt chia sẻ</span>
          <span aria-hidden="true">·</span>
          <span>{saveCount} lượt lưu</span>
        </span>
      </div>

      <div className="feed-post__actions">
        <button
          className={liked ? 'is-active' : ''}
          aria-pressed={liked}
          disabled={likePending}
          onClick={handleToggleLike}
          type="button"
        >
          <PostCardIcon name={liked ? 'likeFilled' : 'like'} /> {liked ? 'Đã thích' : 'Thích'}
        </button>
        <button
          className={showComments ? 'is-active' : ''}
          aria-expanded={showComments}
          onClick={() => setShowComments((value) => !value)}
          type="button"
        >
          <PostCardIcon name="comment" /> Bình luận
        </button>
        <button onClick={handleShare} type="button">
          <PostCardIcon name="share" /> Chia sẻ
        </button>
        <button
          className={saved ? 'is-active' : ''}
          aria-pressed={saved}
          disabled={savePending}
          onClick={handleToggleSave}
          type="button"
        >
          <PostCardIcon name={saved ? 'bookmarkFilled' : 'bookmark'} /> {saved ? 'Đã lưu' : 'Lưu lại'}
        </button>
      </div>

      {showComments && (
        <PostComments
          postId={post.id}
          authenticated={authenticated}
          onNotify={onNotify}
          onCountDelta={(delta) => setCommentCount((c) => Math.max(0, c + delta))}
          onCountChange={(nextCount) => setCommentCount(Math.max(0, nextCount))}
        />
      )}

      {likesModalOpen && (
        <div
          className="social-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Người đã thích bài viết"
          onMouseDown={(event) => event.target === event.currentTarget && setLikesModalOpen(false)}
        >
          <div className="social-modal">
            <header className="social-modal__head">
              <h2>Người đã thích ({reactionCount})</h2>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setLikesModalOpen(false)}
              >
                <PostCardIcon name="close" size={18} />
              </button>
            </header>
            <div className="social-modal__body">
              {likesLoading ? (
                <p className="post-comment-state" role="status">Đang tải danh sách…</p>
              ) : likesUsers.length === 0 ? (
                <p className="post-comment-state">Chưa có lượt thích nào.</p>
              ) : (
                <ul className="social-likes-list">
                  {likesUsers.map((user) => (
                    <li key={user.userId}>
                      <Link
                        className="social-likes-list__user"
                        to={`/users/${user.userId}`}
                        onClick={() => setLikesModalOpen(false)}
                      >
                        <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="sm" />
                        <div>
                          <strong>{user.fullName}</strong>
                          <small>{user.majorName || user.facultyName || 'Sinh viên EduShare'}</small>
                        </div>
                      </Link>
                      <FriendActionButtons
                        userId={user.userId}
                        relationshipStatus={user.relationshipStatus}
                        authenticated={authenticated}
                        compact
                        onNotify={onNotify}
                        onStatusChange={(nextStatus) => {
                          setLikesUsers((prev) =>
                            prev.map((item) =>
                              item.userId === user.userId ? { ...item, relationshipStatus: nextStatus } : item))
                        }}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {lightboxIndex !== null && images[lightboxIndex] && (
        <div
          className="feed-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Trình xem ảnh bài viết"
          onMouseDown={(event) => event.target === event.currentTarget && setLightboxIndex(null)}
        >
          <div className="feed-lightbox">
            <button
              type="button"
              className="feed-lightbox__close"
              aria-label="Đóng trình xem ảnh"
              onClick={() => setLightboxIndex(null)}
            >
              <PostCardIcon name="close" size={20} />
            </button>
            {images.length > 1 && (
              <button
                type="button"
                className="feed-lightbox__nav feed-lightbox__nav--prev"
                aria-label="Ảnh trước"
                onClick={() => setLightboxIndex((index) => (index - 1 + images.length) % images.length)}
              >
                <PostCardIcon name="chevronLeft" size={22} />
              </button>
            )}
            <img src={images[lightboxIndex].imageUrl} alt={`Ảnh đính kèm ${lightboxIndex + 1}`} />
            {images.length > 1 && (
              <button
                type="button"
                className="feed-lightbox__nav feed-lightbox__nav--next"
                aria-label="Ảnh tiếp theo"
                onClick={() => setLightboxIndex((index) => (index + 1) % images.length)}
              >
                <PostCardIcon name="chevron" size={22} />
              </button>
            )}
            {images.length > 1 && (
              <div className="feed-lightbox__counter">{lightboxIndex + 1} / {images.length}</div>
            )}
          </div>
        </div>
      )}

      {isOwner && (
        <PostEditModal
          open={editModalOpen}
          postId={post.id}
          currentUser={currentUser}
          onClose={() => setEditModalOpen(false)}
          onSaved={(payload) => onUpdated?.(payload)}
          onNotify={onNotify}
        />
      )}

      {deleteConfirmOpen && (
        <div
          className="social-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deletePending) setDeleteConfirmOpen(false)
          }}
        >
          <section
            className="social-modal post-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`delete-post-title-${post.id}`}
          >
            <header className="social-modal__head">
              <h2 id={`delete-post-title-${post.id}`}>Xóa bài viết?</h2>
              <button
                type="button"
                aria-label="Đóng"
                disabled={deletePending}
                onClick={() => setDeleteConfirmOpen(false)}
              >
                <PostCardIcon name="close" size={18} />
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
                  onClick={() => setDeleteConfirmOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="social-btn social-btn--danger"
                  disabled={deletePending}
                  onClick={handleConfirmDelete}
                >
                  {deletePending ? 'Đang xóa…' : 'Xóa bài viết'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </article>
  )
}
