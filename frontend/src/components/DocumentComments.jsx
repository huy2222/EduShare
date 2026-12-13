import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDocumentDate } from '../services/documentDisplay'
import { getDocumentComments, postDocumentComment, setDocumentCommentLike } from '../services/libraryApi'
import { DocumentPagination } from './DocumentCards'
import ReportModal from './ReportModal'
import UserAvatar from './UserAvatar'

function useCommentPage(documentId, authenticated, parentId, enabled = true) {
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!enabled) return
    let active = true
    getDocumentComments(documentId, page, { authenticated, parentId })
      .then(({ result: data }) => { if (active) setResult(data) })
      .catch((err) => { if (active) setError(err.message) })
    return () => { active = false }
  }, [documentId, authenticated, parentId, enabled, page, revision])

  function changePage(nextPage) {
    setResult(null)
    setError('')
    setPage(nextPage)
  }

  function refresh(nextPage = page) {
    changePage(nextPage)
    setRevision((value) => value + 1)
  }

  return { page, result, error, changePage, refresh }
}

function CommentForm({ documentId, parentId, replyToAuthor = '', onPosted, onCancel, notify }) {
  const inputId = useId()
  const [draft, setDraft] = useState('')
  const [posting, setPosting] = useState(false)
  const label = parentId ? 'Nội dung trả lời' : 'Bình luận của bạn'

  async function submit(event) {
    event.preventDefault()
    if (!draft.trim() || posting) return
    setPosting(true)
    try {
      await postDocumentComment(documentId, draft.trim(), parentId)
      setDraft('')
      onPosted()
      notify(parentId ? 'Đã gửi trả lời.' : 'Đã gửi bình luận.')
    } catch (err) {
      if (!err.sessionExpired) notify(err.message, true)
    } finally {
      setPosting(false)
    }
  }

  return (
    <form className="reader-comment-form" onSubmit={submit}>
      <label htmlFor={inputId}>{label}</label>
      <textarea id={inputId} disabled={posting} maxLength={2000} rows={3} value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={parentId
          ? (replyToAuthor ? `Trả lời ${replyToAuthor}…` : 'Viết câu trả lời…')
          : 'Chia sẻ cảm nhận hoặc đặt câu hỏi về tài liệu…'} />
      <div className="reader-comment-form-actions">
        {onCancel && <button type="button" className="reader-button" disabled={posting} onClick={onCancel}>Hủy</button>}
        <button className="reader-button reader-button--primary" disabled={posting || !draft.trim()}>
          {posting ? 'Đang gửi…' : parentId ? 'Gửi trả lời' : 'Gửi bình luận'}
        </button>
      </div>
    </form>
  )
}

function CommentItem({ documentId, comment, depth = 0, authenticated, loginLink, onReply, onReport, reportedIds, notify }) {
  const [likes, setLikes] = useState(null)
  const [pending, setPending] = useState(false)
  const liked = likes?.liked ?? comment.liked ?? false
  const likeCount = likes?.likeCount ?? comment.likeCount ?? 0
  const isReported = Boolean(comment.reported) || reportedIds?.has(comment.id)
  const profilePath = comment.authorId ? `/users/${comment.authorId}` : null

  async function toggleLike() {
    if (pending) return
    setPending(true)
    try {
      const { result } = await setDocumentCommentLike(documentId, comment.id, !liked)
      setLikes(result)
    } catch (err) {
      if (!err.sessionExpired) notify(err.message, true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="reader-comment">
      {profilePath ? (
        <Link to={profilePath} className="reader-comment__avatar-link">
          <UserAvatar name={comment.author} avatarUrl={comment.authorAvatarUrl} size="sm" />
        </Link>
      ) : (
        <UserAvatar name={comment.author} avatarUrl={comment.authorAvatarUrl} size="sm" />
      )}
      <div className="reader-comment-body">
        <header>
          {profilePath ? (
            <Link className="reader-comment__author-link" to={profilePath}><strong>{comment.author}</strong></Link>
          ) : (
            <strong>{comment.author}</strong>
          )}
          {comment.replyToAuthor && depth > 1 && (
            <span className="reader-comment__reply-ref">trả lời {comment.replyToAuthor}</span>
          )}
          <time dateTime={comment.createdAt}>{formatDocumentDate(comment.createdAt)}</time>
        </header>
        <p>{comment.body}</p>
        <div className="reader-comment-actions">
          {authenticated ? (
            <button type="button" aria-pressed={liked} disabled={pending} onClick={toggleLike}>
              {liked ? 'Đã thích' : 'Thích'} ({likeCount})
            </button>
          ) : <span>{loginLink('Thích')} ({likeCount})</span>}
          {onReply && depth < 8 && (authenticated
            ? <button type="button" onClick={onReply}>Trả lời</button>
            : loginLink('Trả lời'))}
          {authenticated && !comment.isOwner && onReport && (
            <button
              type="button"
              disabled={isReported}
              onClick={() => onReport(comment)}
            >
              {isReported ? 'Đã báo cáo' : 'Báo cáo'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function CommentPageStatus({ pagination, loading }) {
  if (pagination.error) return (
    <p role="alert">
      {pagination.error} <button type="button" onClick={() => pagination.refresh()}>Thử lại</button>
    </p>
  )
  return !pagination.result && <p role="status">{loading}</p>
}

function CommentThread({ documentId, comment, depth = 0, authenticated, loginLink, onReport, reportedIds, notify }) {
  const [replying, setReplying] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [addedReplies, setAddedReplies] = useState(0)
  const replyListId = useId()
  const replies = useCommentPage(documentId, authenticated, comment.id, expanded)
  const replyCount = replies.result?.total ?? (comment.replyCount ?? 0) + addedReplies
  const capIndent = depth >= 4

  return (
    <li>
      <CommentItem documentId={documentId} comment={comment} depth={depth} authenticated={authenticated} loginLink={loginLink} notify={notify}
        onReply={() => setReplying((current) => !current)} onReport={onReport} reportedIds={reportedIds} />
      {replying && authenticated && (
        <div className={`reader-comment-thread${capIndent ? ' reader-comment-thread--flat' : ''}`}>
          <CommentForm documentId={documentId} parentId={comment.id} replyToAuthor={comment.author} notify={notify}
            onCancel={() => setReplying(false)}
            onPosted={() => {
              setReplying(false)
              setAddedReplies((value) => value + 1)
              setExpanded(true)
              replies.refresh(0)
            }} />
        </div>
      )}
      {replyCount > 0 && (
        <button type="button" className="reader-replies-toggle" aria-expanded={expanded}
          aria-controls={expanded ? replyListId : undefined} onClick={() => setExpanded((value) => !value)}>
          {expanded ? 'Ẩn trả lời' : `Xem ${replyCount} trả lời`}
        </button>
      )}
      {expanded && (
        <div className={`reader-comment-thread${capIndent ? ' reader-comment-thread--flat' : ''}`} id={replyListId}>
          <CommentPageStatus pagination={replies} loading="Đang tải trả lời…" />
          {replies.result && (
            <>
              <ul className="reader-comments">
                {replies.result.items.map((reply) => (
                  <CommentThread
                    key={reply.id}
                    documentId={documentId}
                    comment={reply}
                    depth={depth + 1}
                    authenticated={authenticated}
                    loginLink={loginLink}
                    onReport={onReport}
                    reportedIds={reportedIds}
                    notify={notify}
                  />
                ))}
              </ul>
              <DocumentPagination page={replies.page} hasNext={replies.result.hasNext} onChange={replies.changePage} />
            </>
          )}
        </div>
      )}
    </li>
  )
}

export default function DocumentComments({ documentId, authenticated, loginLink, notify }) {
  const comments = useCommentPage(documentId, authenticated)
  const [reportingComment, setReportingComment] = useState(null)
  const [reportedIds, setReportedIds] = useState(() => new Set())

  return (
    <section className="reader-panel" aria-labelledby="document-comments-title">
      <h2 id="document-comments-title">Bình luận &amp; Thảo luận{comments.result ? ` (${comments.result.total})` : ''}</h2>
      {authenticated ? (
        <CommentForm documentId={documentId} onPosted={() => comments.refresh(0)} notify={notify} />
      ) : <p>{loginLink('Đăng nhập để bình luận')}</p>}
      <CommentPageStatus pagination={comments} loading="Đang tải bình luận…" />
      {comments.result && (
        <>
          {comments.result.items.length === 0 && <p>Chưa có bình luận.</p>}
          <ul className="reader-comments">
            {comments.result.items.map((comment) => (
              <CommentThread key={comment.id} documentId={documentId} comment={comment} depth={0}
                authenticated={authenticated} loginLink={loginLink}
                onReport={setReportingComment} reportedIds={reportedIds} notify={notify} />
            ))}
          </ul>
          <DocumentPagination page={comments.page} hasNext={comments.result.hasNext} onChange={comments.changePage} />
        </>
      )}
      <ReportModal
        open={Boolean(reportingComment)}
        targetType="COMMENT"
        targetId={reportingComment?.id}
        targetLabel={reportingComment?.body || ''}
        onClose={() => setReportingComment(null)}
        onSubmitted={() => {
          if (reportingComment?.id) {
            setReportedIds((previous) => new Set([...previous, reportingComment.id]))
          }
          notify('Đã gửi báo cáo bình luận. Cảm ơn bạn đã góp ý.')
        }}
      />
    </section>
  )
}
