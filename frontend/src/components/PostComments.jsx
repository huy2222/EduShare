import { useEffect, useEffectEvent, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import UserAvatar from './UserAvatar'
import ReportModal from './ReportModal'
import {
  createPostComment,
  deletePostComment,
  getPostComments,
  setPostCommentLike,
  updatePostComment,
} from '../services/postApi'

function formatCommentTime(value) {
  if (!value) return 'Vừa xong'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Vừa xong'
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000))
  if (minutes < 1) return 'Vừa xong'
  if (minutes < 60) return `${minutes} phút trước`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} ngày trước`
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
}

function CommentForm({
  postId,
  parentId = null,
  replyToAuthor = '',
  initialValue = '',
  submitLabel = 'Gửi',
  placeholder = 'Viết bình luận…',
  onSubmitted,
  onCancel,
  onNotify,
  isEdit = false,
  commentId = null,
}) {
  const inputId = useId()
  const [draft, setDraft] = useState(initialValue)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || submitting) return
    setSubmitting(true)
    try {
      const response = isEdit
        ? await updatePostComment(postId, commentId, trimmed)
        : await createPostComment(postId, trimmed, parentId)
      setDraft('')
      onSubmitted?.(response.result)
    } catch (error) {
      onNotify?.(error.message || 'Không thể lưu bình luận.', true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="post-comment-form" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor={inputId}>
        {isEdit ? 'Chỉnh sửa bình luận' : replyToAuthor ? `Trả lời ${replyToAuthor}` : 'Viết bình luận'}
      </label>
      <div className="post-comment-form__row">
        <input
          id={inputId}
          type="text"
          maxLength={2000}
          disabled={submitting}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={replyToAuthor ? `Trả lời ${replyToAuthor}…` : placeholder}
        />
        {onCancel && (
          <button
            type="button"
            className="social-btn social-btn--ghost social-btn--sm"
            disabled={submitting}
            onClick={onCancel}
          >
            Hủy
          </button>
        )}
        <button
          type="submit"
          className="social-btn social-btn--primary social-btn--sm"
          disabled={submitting || !draft.trim()}
        >
          {submitting ? 'Đang gửi…' : submitLabel}
        </button>
      </div>
    </form>
  )
}

function PostCommentNode({
  postId,
  comment,
  depth = 0,
  authenticated,
  reportedIds,
  onReport,
  onNotify,
  onCountDelta,
  onRequestDelete,
  onDeletedNode,
}) {
  const [node, setNode] = useState(comment)
  const [replying, setReplying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [children, setChildren] = useState([])
  const [childPage, setChildPage] = useState(0)
  const [childHasNext, setChildHasNext] = useState(false)
  const [childTotal, setChildTotal] = useState(comment.replyCount || 0)
  const [childrenLoading, setChildrenLoading] = useState(false)
  const [childrenError, setChildrenError] = useState('')
  const [likeBusy, setLikeBusy] = useState(false)

  useEffect(() => {
    setNode(comment)
    setChildTotal(comment.replyCount || 0)
  }, [comment])

  const loadChildren = async (nextPage = 0, append = false) => {
    setChildrenLoading(true)
    setChildrenError('')
    try {
      const response = await getPostComments(postId, { parentId: node.id, page: nextPage, size: 15 })
      const data = response.result
      const items = data?.items || []
      setChildren((prev) => (append ? [...prev, ...items] : items))
      setChildPage(data?.page ?? nextPage)
      setChildHasNext(Boolean(data?.hasNext))
      setChildTotal(data?.totalElements ?? items.length)
      setExpanded(true)
    } catch (error) {
      setChildrenError(error.message || 'Không thể tải phản hồi.')
    } finally {
      setChildrenLoading(false)
    }
  }

  const toggleExpand = () => {
    if (expanded) {
      setExpanded(false)
      return
    }
    if (children.length > 0) {
      setExpanded(true)
    } else {
      loadChildren(0, false)
    }
  }

  const toggleLike = async () => {
    if (!authenticated || likeBusy || node.deleted) return
    setLikeBusy(true)
    try {
      const nextLiked = !node.liked
      const response = await setPostCommentLike(postId, node.id, nextLiked)
      setNode((prev) => ({
        ...prev,
        liked: response.result?.liked ?? nextLiked,
        likeCount: response.result?.likeCount ?? prev.likeCount,
      }))
    } catch (error) {
      onNotify?.(error.message || 'Không thể cập nhật lượt thích.', true)
    } finally {
      setLikeBusy(false)
    }
  }

  const requestDelete = () => {
    onRequestDelete?.({
      comment: node,
      hasReplies: childTotal > 0 || children.length > 0,
      onRemoved: () => onDeletedNode?.(node.id),
    })
  }

  const isReported = Boolean(node.reported) || reportedIds?.has(node.id)
  const capIndent = depth >= 4

  return (
    <li className={`post-comment-node${capIndent ? ' post-comment-node--flat-child' : ''}`}>
      <div className="post-comment-item">
        {node.authorId && !node.deleted ? (
          <Link to={`/users/${node.authorId}`} className="post-comment-item__avatar">
            <UserAvatar name={node.author || node.authorName} avatarUrl={node.authorAvatarUrl} size="sm" />
          </Link>
        ) : (
          <span className="post-comment-item__avatar">
            <UserAvatar name={node.author || node.authorName} avatarUrl={node.authorAvatarUrl} size="sm" />
          </span>
        )}
        <div className="post-comment-item__body">
          {editing ? (
            <CommentForm
              postId={postId}
              commentId={node.id}
              isEdit
              initialValue={node.content}
              submitLabel="Lưu"
              onNotify={onNotify}
              onCancel={() => setEditing(false)}
              onSubmitted={(updated) => {
                setNode(updated)
                setEditing(false)
                onNotify?.('Đã cập nhật bình luận.')
              }}
            />
          ) : (
            <div className={`post-comment-bubble${node.deleted ? ' is-deleted' : ''}`}>
              <header className="post-comment-bubble__head">
                {node.authorId && !node.deleted ? (
                  <Link to={`/users/${node.authorId}`}><strong>{node.author || node.authorName}</strong></Link>
                ) : (
                  <strong>{node.author || node.authorName}</strong>
                )}
                {node.replyToAuthor && depth > 1 && (
                  <span className="post-comment-reply-ref">trả lời {node.replyToAuthor}</span>
                )}
              </header>
              <p>{node.content}</p>
            </div>
          )}

          <div className="post-comment-meta">
            <time dateTime={node.createdAt}>{formatCommentTime(node.createdAt)}</time>
            {node.edited && !node.deleted && <span>· Đã sửa</span>}
            {!node.deleted && (
              <>
                {authenticated ? (
                  <button
                    type="button"
                    className={node.liked ? 'is-active' : ''}
                    aria-pressed={Boolean(node.liked)}
                    disabled={likeBusy}
                    onClick={toggleLike}
                  >
                    {node.liked ? 'Đã thích' : 'Thích'}{node.likeCount > 0 ? ` (${node.likeCount})` : ''}
                  </button>
                ) : (
                  <span>Thích{node.likeCount > 0 ? ` (${node.likeCount})` : ''}</span>
                )}
                {authenticated && depth < 8 && (
                  <button type="button" onClick={() => setReplying((v) => !v)}>
                    Trả lời
                  </button>
                )}
                {node.isOwner && (
                  <button type="button" onClick={() => setEditing((v) => !v)}>
                    Sửa
                  </button>
                )}
                {node.canDelete && (
                  <button type="button" onClick={requestDelete}>
                    Xóa
                  </button>
                )}
                {authenticated && !node.isOwner && (
                  <button
                    type="button"
                    disabled={isReported}
                    onClick={() => onReport?.(node)}
                  >
                    {isReported ? 'Đã báo cáo' : 'Báo cáo'}
                  </button>
                )}
              </>
            )}
          </div>

          {replying && authenticated && (
            <div className="post-comment-reply-box">
              <CommentForm
                postId={postId}
                parentId={node.id}
                replyToAuthor={node.author}
                submitLabel="Trả lời"
                onNotify={onNotify}
                onCancel={() => setReplying(false)}
                onSubmitted={(created) => {
                  setReplying(false)
                  setChildTotal((c) => c + 1)
                  onCountDelta?.(1)
                  if (expanded) {
                    setChildren((prev) => [...prev, created])
                  } else {
                    loadChildren(0, false)
                  }
                }}
              />
            </div>
          )}

          {childTotal > 0 && (
            <button
              type="button"
              className="post-comment-toggle-replies"
              aria-expanded={expanded}
              onClick={toggleExpand}
            >
              {expanded ? 'Ẩn phản hồi' : `Xem ${childTotal} phản hồi`}
            </button>
          )}

          {expanded && (
            <div className="post-comment-children-wrap">
              {childrenLoading && children.length === 0 && (
                <p className="post-comment-state" role="status">Đang tải phản hồi…</p>
              )}
              {childrenError && (
                <p className="post-comment-state is-error" role="alert">
                  {childrenError}{' '}
                  <button type="button" onClick={() => loadChildren(0, false)}>Thử lại</button>
                </p>
              )}
              {children.length > 0 && (
                <ul className="post-comment-children">
                  {children.map((child) => (
                    <PostCommentNode
                      key={child.id}
                      postId={postId}
                      comment={child}
                      depth={depth + 1}
                      authenticated={authenticated}
                      reportedIds={reportedIds}
                      onReport={onReport}
                      onNotify={onNotify}
                      onCountDelta={onCountDelta}
                      onRequestDelete={onRequestDelete}
                      onDeletedNode={(deletedId) => {
                        setChildren((prev) => prev.filter((item) => item.id !== deletedId))
                        setChildTotal((c) => Math.max(0, c - 1))
                      }}
                    />
                  ))}
                </ul>
              )}
              {childHasNext && (
                <button
                  type="button"
                  className="post-comment-more"
                  disabled={childrenLoading}
                  onClick={() => loadChildren(childPage + 1, true)}
                >
                  {childrenLoading ? 'Đang tải…' : 'Xem thêm phản hồi'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  )
}

export default function PostComments({ postId, authenticated = false, onNotify, onCountDelta, onCountChange }) {
  const [comments, setComments] = useState([])
  const [page, setPage] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reportingComment, setReportingComment] = useState(null)
  const [reportedIds, setReportedIds] = useState(() => new Set())
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!pendingDelete) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !deleting) {
        setPendingDelete(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pendingDelete, deleting])

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return
    setDeleting(true)
    try {
      const response = await deletePostComment(postId, pendingDelete.comment.id)
      pendingDelete.onRemoved?.()
      if (typeof response?.result?.commentCount === 'number') {
        onCountChange?.(response.result.commentCount)
      } else {
        onCountDelta?.(-(response?.result?.deletedCount ?? 1))
      }
      setPendingDelete(null)
      onNotify?.('Đã xóa bình luận.')
    } catch (err) {
      onNotify?.(err.message || 'Không thể xóa bình luận.', true)
    } finally {
      setDeleting(false)
    }
  }

  const loadRootComments = async (nextPage = 0, append = false) => {
    setLoading(true)
    setError('')
    try {
      const response = await getPostComments(postId, { page: nextPage, size: 10 })
      const data = response.result
      const items = data?.items || []
      setComments((prev) => (append ? [...prev, ...items] : items))
      setPage(data?.page ?? nextPage)
      setHasNext(Boolean(data?.hasNext))
      if (nextPage === 0 && typeof data?.totalVisibleComments === 'number') {
        onCountChange?.(data.totalVisibleComments)
      }
    } catch (err) {
      setError(err.message || 'Không thể tải bình luận.')
    } finally {
      setLoading(false)
    }
  }

  // Parent callbacks can change when we publish a new comment count.
  const loadFirstPage = useEffectEvent(() => loadRootComments(0, false))
  useEffect(() => {
    loadFirstPage()
  }, [postId])

  return (
    <div className="feed-comments post-comments">
      {authenticated ? (
        <CommentForm
          postId={postId}
          placeholder="Viết bình luận công khai…"
          submitLabel="Gửi"
          onNotify={onNotify}
          onSubmitted={(created) => {
            setComments((prev) => [created, ...prev])
            onCountDelta?.(1)
            onNotify?.('Đã gửi bình luận.')
          }}
        />
      ) : (
        <p className="post-comment-login">
          <Link to="/login">Đăng nhập để bình luận</Link>
        </p>
      )}

      {loading && comments.length === 0 && (
        <p className="post-comment-state" role="status">Đang tải bình luận…</p>
      )}
      {error && (
        <p className="post-comment-state is-error" role="alert">
          {error}{' '}
          <button type="button" onClick={() => loadRootComments(0, false)}>Thử lại</button>
        </p>
      )}
      {!loading && !error && comments.length === 0 && (
        <p className="post-comment-state">Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ ý kiến.</p>
      )}

      {comments.length > 0 && (
        <ul className="post-comment-list">
          {comments.map((comment) => (
            <PostCommentNode
              key={comment.id}
              postId={postId}
              comment={comment}
              depth={0}
              authenticated={authenticated}
              reportedIds={reportedIds}
              onReport={setReportingComment}
              onNotify={onNotify}
              onCountDelta={onCountDelta}
              onRequestDelete={setPendingDelete}
              onDeletedNode={(deletedId) => {
                setComments((prev) => prev.filter((item) => item.id !== deletedId))
              }}
            />
          ))}
        </ul>
      )}

      {hasNext && (
        <button
          type="button"
          className="post-comment-more"
          disabled={loading}
          onClick={() => loadRootComments(page + 1, true)}
        >
          {loading ? 'Đang tải…' : 'Xem thêm bình luận'}
        </button>
      )}

      <ReportModal
        open={Boolean(reportingComment)}
        targetType="POST_COMMENT"
        targetId={reportingComment?.id}
        targetLabel={reportingComment?.content || ''}
        onClose={() => setReportingComment(null)}
        onSubmitted={() => {
          if (reportingComment?.id) {
            setReportedIds((prev) => new Set([...prev, reportingComment.id]))
          }
          onNotify?.('Đã gửi báo cáo bình luận. Cảm ơn bạn đã góp ý.')
        }}
      />

      {pendingDelete && (
        <div
          className="social-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-comment-dialog-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setPendingDelete(null)
            }
          }}
        >
          <div className="social-modal">
            <header className="social-modal__head">
              <h2 id="delete-comment-dialog-title">Xóa bình luận?</h2>
              <button
                type="button"
                aria-label="Đóng"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
              >
                <svg
                  aria-hidden="true"
                  width={18}
                  height={18}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m18 6-12 12" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </header>
            <div className="social-modal__body">
              <p className="social-modal__desc">
                {pendingDelete.hasReplies
                  ? 'Bạn có chắc chắn muốn xóa bình luận này không? Tất cả phản hồi thuộc bình luận này cũng sẽ bị xóa theo và không thể hoàn tác.'
                  : 'Bạn có chắc chắn muốn xóa bình luận này không? Hành động này không thể hoàn tác.'}
              </p>
              <div className="social-modal__actions">
                <button
                  type="button"
                  className="social-btn social-btn--ghost"
                  disabled={deleting}
                  onClick={() => setPendingDelete(null)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="social-btn social-btn--danger"
                  disabled={deleting}
                  onClick={confirmDelete}
                >
                  {deleting ? 'Đang xóa…' : 'Xóa bình luận'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
