import { useEffect, useState } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import {
  AdminIcon,
  LoadingOverlay,
  Modal,
  Pagination,
  formatAdminNumber,
} from '../components/AdminUi'
import { hasPermission, sectionPermissions } from '../services/adminAccess'
import {
  getAdminReport,
  getAdminReportPreview,
  getAdminReportStats,
  getAdminReports,
  resolveAdminReport,
  restoreAdminReportTarget,
  startAdminReportReview,
} from '../services/adminApi'
import { formatDocumentSize } from '../services/documentDisplay'
import { REPORT_REASON_LABELS, REPORT_REASONS } from '../services/reportApi'

const TARGET_TYPE_LABELS = {
  DOCUMENT: 'Tài liệu',
  POST: 'Bài viết',
  COMMENT: 'Bình luận tài liệu',
  POST_COMMENT: 'Bình luận bài viết',
  QUIZ: 'Bộ quiz',
}

const TARGET_BADGE_LABELS = {
  DOCUMENT: 'TÀI LIỆU',
  POST: 'BÀI VIẾT',
  COMMENT: 'BÌNH LUẬN',
  POST_COMMENT: 'BL BÀI VIẾT',
  QUIZ: 'QUIZ',
}

const REPORT_STATUS_META = {
  PENDING: { key: 'pending', label: 'Chờ xử lý' },
  IN_REVIEW: { key: 'in-review', label: 'Đang xem xét' },
  RESOLVED: { key: 'approved', label: 'Đã ẩn nội dung' },
  DISMISSED: { key: 'rejected', label: 'Đã từ chối' },
}

const TARGET_STATUS_LABELS = {
  PUBLISHED: 'Đang hiển thị',
  VISIBLE: 'Đang hiển thị',
  HIDDEN: 'Đã ẩn',
  DRAFT: 'Bản nháp',
  UNPUBLISHED: 'Chưa công khai',
  DELETED: 'Đã xóa',
  ARCHIVED: 'Đã lưu trữ',
}

const QUIZ_DIFFICULTY_LABELS = {
  BASIC: 'Cơ bản',
  INTERMEDIATE: 'Trung bình',
  ADVANCED: 'Nâng cao',
}

const QUIZ_QUESTION_TYPE_LABELS = {
  SINGLE_CHOICE: 'Một đáp án đúng',
  MULTIPLE_CHOICE: 'Nhiều đáp án đúng',
  TRUE_FALSE: 'Đúng / Sai',
}

const POST_VISIBILITY_LABELS = {
  PUBLIC: 'Công khai',
  FRIENDS: 'Chỉ bạn bè',
  FOLLOWERS: 'Người theo dõi',
  PRIVATE: 'Chỉ mình tôi',
}

const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString('vi-VN') : '—'

const formatStat = (value) =>
  value == null ? '—' : formatAdminNumber(value)

function ExternalLinkIcon({ size = 14 }) {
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
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  )
}

function ReportNavLink({ to, newTab = false, className = '', children }) {
  const inRouter = useInRouterContext()
  if (newTab || !inRouter) {
    return (
      <a
        href={to}
        className={className}
        target={newTab ? '_blank' : undefined}
        rel={newTab ? 'noreferrer' : undefined}
      >
        {children}
      </a>
    )
  }
  return (
    <Link to={to} className={className}>
      {children}
    </Link>
  )
}

function getTargetLinks(detail, currentUser) {
  if (!detail) return []
  const canViewAdminDocs = hasPermission(currentUser, ...sectionPermissions.documents)
  const canViewAdminPosts = hasPermission(currentUser, ...sectionPermissions.posts)
  const links = []
  const isPublished = (status) => ['PUBLISHED', 'APPROVED'].includes(status)

  if (detail.targetType === 'DOCUMENT') {
    const docId = detail.document?.id || detail.targetId
    const status = detail.document?.status || detail.targetStatus
    if (docId && canViewAdminDocs) {
      links.push({ to: `/admin/documents/${docId}`, label: 'Chi tiết quản trị', primary: true, newTab: false })
    }
    if (docId && isPublished(status)) {
      links.push({ to: `/documents/${docId}`, label: 'Xem tài liệu', primary: !canViewAdminDocs, newTab: true })
    }
  } else if (detail.targetType === 'POST') {
    const postId = detail.post?.id || detail.targetId
    const status = detail.post?.status || detail.targetStatus
    if (postId && canViewAdminPosts) {
      links.push({ to: `/admin/posts/${postId}`, label: 'Chi tiết quản trị', primary: true, newTab: false })
    }
    if (postId && isPublished(status)) {
      links.push({ to: `/posts/${postId}`, label: 'Xem bài viết', primary: !canViewAdminPosts, newTab: true })
    }
  } else if (detail.targetType === 'QUIZ') {
    const quizId = detail.quiz?.id || detail.targetId
    const status = detail.quiz?.status || detail.targetStatus
    const canManageQuizzes = hasPermission(currentUser, ...sectionPermissions.quizzes)
    if (canManageQuizzes) {
      links.push({ to: '/admin/quizzes', label: 'Quản lý trắc nghiệm', primary: !isPublished(status), newTab: false })
    }
    if (quizId && isPublished(status)) {
      links.push({ to: `/quizzes/${quizId}`, label: 'Xem bộ trắc nghiệm', primary: true, newTab: true })
    }
  } else if (detail.targetType === 'COMMENT') {
    const docId = detail.comment?.documentId
    if (docId && canViewAdminDocs) {
      links.push({ to: `/admin/documents/${docId}`, label: 'Chi tiết tài liệu', primary: true, newTab: false })
    }
    if (docId) {
      links.push({ to: `/documents/${docId}`, label: 'Xem tài liệu gốc', primary: !canViewAdminDocs, newTab: true })
    }
  } else if (detail.targetType === 'POST_COMMENT') {
    const postId = detail.postComment?.postId
    if (postId && canViewAdminPosts) {
      links.push({ to: `/admin/posts/${postId}`, label: 'Chi tiết bài viết', primary: true, newTab: false })
    }
    if (postId) {
      links.push({ to: `/posts/${postId}`, label: 'Xem bài viết gốc', primary: !canViewAdminPosts, newTab: true })
    }
  }
  return links
}

export default function AdminReportsPage({ currentUser, initialReportId = null }) {
  const canReview = hasPermission(currentUser, 'REPORT_REVIEW', 'REPORT_RESOLVE')
  const canResolve = hasPermission(currentUser, 'REPORT_RESOLVE')
  const canRestoreTarget = hasPermission(
    currentUser,
    'REPORT_RESOLVE',
    'DOCUMENT_HIDE',
    'POST_HIDE',
    'QUIZ_HIDE',
    'COMMENT_MODERATE',
  )

  const [reports, setReports] = useState([])
  const [stats, setStats] = useState(null)
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('PENDING')
  const [typeFilter, setTypeFilter] = useState('')
  const [reasonFilter, setReasonFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)

  const [detail, setDetail] = useState(null)
  const [previewState, setPreviewState] = useState({ status: 'idle', url: '', error: '' })
  const [decisionModal, setDecisionModal] = useState(null)
  const [restoreModalOpen, setRestoreModalOpen] = useState(false)
  const [restoreReason, setRestoreReason] = useState('')
  const [restoreError, setRestoreError] = useState('')
  const [resolutionNote, setResolutionNote] = useState('')
  const [closeOtherOpenReports, setCloseOtherOpenReports] = useState(true)
  const [noteError, setNoteError] = useState('')

  useEffect(() => {
    if (!initialReportId) return undefined
    let active = true
    setBusy('Đang mở chi tiết báo cáo…')
    setError('')
    getAdminReport(initialReportId)
      .then((response) => {
        if (active) setDetail(response.result)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Không thể tải chi tiết báo cáo.')
      })
      .finally(() => {
        if (active) setBusy('')
      })
    return () => {
      active = false
    }
  }, [initialReportId])

  useEffect(() => {
    let active = true
    const fetchReports = () => {
      setLoading(true)
      Promise.all([
        getAdminReports({
          page,
          size: 10,
          search: query.trim(),
          status: statusFilter,
          targetType: typeFilter,
          reason: reasonFilter,
        }),
        getAdminReportStats(),
      ])
        .then(([listRes, statsRes]) => {
          if (!active) return
          setReports(listRes.result?.items || [])
          setTotal(listRes.result?.totalElements || 0)
          setStats(statsRes.result || null)
          setError('')
        })
        .catch((err) => {
          if (active) setError(err.message || 'Không thể tải danh sách báo cáo.')
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }

    if (!query) {
      fetchReports()
      return () => {
        active = false
      }
    }

    const timer = window.setTimeout(fetchReports, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [page, query, statusFilter, typeFilter, reasonFilter, reload])

  const previewId = detail?.targetType === 'DOCUMENT' && detail.document?.previewAvailable ? detail.id : null
  useEffect(() => {
    if (previewId == null) {
      setPreviewState({ status: 'idle', url: '', error: '' })
      return undefined
    }
    let active = true
    let objectUrl = ''
    setPreviewState({ status: 'loading', url: '', error: '' })
    getAdminReportPreview(previewId)
      .then((blob) => {
        if (!active) return
        if (!blob || !blob.size) {
          setPreviewState({ status: 'unavailable', url: '', error: 'Tài liệu chưa có bản xem trước PDF.' })
          return
        }
        objectUrl = URL.createObjectURL(blob)
        setPreviewState({ status: 'ready', url: objectUrl, error: '' })
      })
      .catch((err) => {
        if (active) {
          setPreviewState({
            status: 'error',
            url: '',
            error: err.message || 'Không thể tải bản xem trước tài liệu.',
          })
        }
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [previewId])

  const openDetail = async (item) => {
    setBusy('Đang mở chi tiết báo cáo…')
    setError('')
    try {
      const response = await getAdminReport(item.id)
      setDetail(response.result)
    } catch (err) {
      setError(err.message || 'Không thể tải chi tiết báo cáo.')
    } finally {
      setBusy('')
    }
  }

  const handleStartReview = async () => {
    if (!detail || !canReview || busy) return
    setBusy('Đang cập nhật trạng thái xem xét…')
    setError('')
    try {
      const response = await startAdminReportReview(detail.id)
      setDetail(response.result)
      setNotice('Đã chuyển báo cáo sang trạng thái đang xem xét.')
      setReload((v) => v + 1)
    } catch (err) {
      setError(err.message || 'Không thể cập nhật trạng thái báo cáo.')
    } finally {
      setBusy('')
    }
  }

  const openDecisionModal = (action) => {
    setResolutionNote('')
    setNoteError('')
    setCloseOtherOpenReports(true)
    setDecisionModal({ action })
  }

  const submitDecision = async (event) => {
    event.preventDefault()
    if (!detail || !decisionModal || busy) return
    const trimmed = resolutionNote.trim()
    if (!trimmed) {
      setNoteError('Vui lòng nhập ghi chú xử lý để lưu lịch sử kiểm duyệt.')
      return
    }
    setBusy(
      decisionModal.action === 'HIDE_TARGET'
        ? 'Đang ẩn nội dung và hoàn tất báo cáo…'
        : 'Đang từ chối báo cáo…',
    )
    setError('')
    try {
      const response = await resolveAdminReport(detail.id, {
        action: decisionModal.action,
        resolutionNote: trimmed,
        closeOtherOpenReports:
          decisionModal.action === 'HIDE_TARGET' ? closeOtherOpenReports : false,
      })
      setDetail(response.result)
      setDecisionModal(null)
      setResolutionNote('')
      setNoteError('')
      setNotice(
        decisionModal.action === 'HIDE_TARGET'
          ? `Đã xác nhận vi phạm và ẩn ${TARGET_TYPE_LABELS[detail.targetType]?.toLowerCase() || 'nội dung'}.`
          : 'Đã từ chối báo cáo vi phạm.',
      )
      setReload((v) => v + 1)
    } catch (err) {
      setNoteError(err.message || 'Không thể xử lý báo cáo.')
    } finally {
      setBusy('')
    }
  }

  const submitRestore = async (event) => {
    event.preventDefault()
    if (!detail || busy) return
    const trimmed = restoreReason.trim()
    if (!trimmed) {
      setRestoreError('Vui lòng nhập lý do khôi phục hiển thị.')
      return
    }
    setBusy('Đang khôi phục hiển thị nội dung…')
    setRestoreError('')
    try {
      const response = await restoreAdminReportTarget(detail.id, trimmed)
      setDetail(response.result)
      setRestoreModalOpen(false)
      setRestoreReason('')
      setNotice(`Đã khôi phục hiển thị ${TARGET_TYPE_LABELS[detail.targetType]?.toLowerCase() || 'nội dung'}.`)
      setReload((v) => v + 1)
    } catch (err) {
      setRestoreError(err.message || 'Không thể khôi phục hiển thị nội dung.')
    } finally {
      setBusy('')
    }
  }

  const resetFilters = () => {
    setQuery('')
    setStatusFilter('')
    setTypeFilter('')
    setReasonFilter('')
    setPage(0)
  }

  const isOpenReport = detail && ['PENDING', 'IN_REVIEW'].includes(detail.status)
  const detailStatusMeta = detail ? REPORT_STATUS_META[detail.status] || REPORT_STATUS_META.PENDING : null
  const targetLabelLower = detail ? (TARGET_TYPE_LABELS[detail.targetType] || 'nội dung').toLowerCase() : 'nội dung'

  const renderTargetPreview = () => {
    if (!detail) return null
    if (detail.targetType === 'DOCUMENT') {
      const doc = detail.document
      return (
        <div className="admin-report-target">
          <div className="admin-report-target__meta">
            <h3>{doc?.title || detail.targetTitle}</h3>
            <dl className="admin-report-dl">
              <div><dt>Môn học</dt><dd>{doc?.subjectCode ? `${doc.subjectCode} · ${doc.subjectName}` : '—'}</dd></div>
              <div><dt>Khoa</dt><dd>{doc?.facultyName || '—'}</dd></div>
              <div><dt>Tệp gốc</dt><dd>{doc?.fileName || '—'} ({doc?.fileType || 'FILE'}{doc?.fileSize ? ` · ${formatDocumentSize(doc.fileSize)}` : ''})</dd></div>
              <div><dt>Người đăng</dt><dd>{detail.targetAuthorName} ({detail.targetAuthorEmail})</dd></div>
              <div><dt>Trạng thái hiện tại</dt><dd>{TARGET_STATUS_LABELS[doc?.status || detail.targetStatus] || detail.targetStatus}</dd></div>
            </dl>
            {doc?.description && (
              <p className="admin-report-target__desc">{doc.description}</p>
            )}
          </div>
          <div className="admin-report-preview-box">
            {previewState.status === 'loading' && (
              <p className="admin-report-preview-state" role="status">Đang tải bản xem trước PDF…</p>
            )}
            {previewState.status === 'ready' && (
              <iframe
                title={`Xem trước tài liệu ${doc?.title || detail.targetTitle}`}
                src={previewState.url}
                className="admin-report-preview-frame"
              />
            )}
            {(previewState.status === 'unavailable' || previewState.status === 'error' || previewState.status === 'idle') && (
              <p className="admin-report-preview-state">
                {previewState.error || doc?.previewError || 'Không có bản xem trước PDF cho tài liệu này.'}
              </p>
            )}
          </div>
        </div>
      )
    }

    if (detail.targetType === 'POST') {
      const post = detail.post
      return (
        <div className="admin-report-target">
          <dl className="admin-report-dl">
            <div><dt>Người đăng</dt><dd>{detail.targetAuthorName} ({detail.targetAuthorEmail})</dd></div>
            <div><dt>Phạm vi</dt><dd>{POST_VISIBILITY_LABELS[post?.visibility] || post?.visibility || '—'}</dd></div>
            <div><dt>Trạng thái hiện tại</dt><dd>{TARGET_STATUS_LABELS[post?.status || detail.targetStatus] || detail.targetStatus}</dd></div>
            <div><dt>Thời gian đăng</dt><dd>{formatDateTime(post?.createdAt)}</dd></div>
          </dl>
          <article className="admin-report-content-box">
            <h4>Nội dung bài viết</h4>
            <p>{post?.content || 'Bài viết không có nội dung văn bản.'}</p>
          </article>
          {Boolean(post?.images?.length) && (
            <div className="admin-report-media-block">
              <h4>Hình ảnh đính kèm ({post.images.length})</h4>
              <div className="admin-post-tab-grid">
                {post.images.map((image, index) => (
                  <figure key={image.id || index} className="admin-post-tab-image">
                    <img src={image.imageUrl} alt={`Ảnh bài viết ${index + 1}`} />
                  </figure>
                ))}
              </div>
            </div>
          )}
          {Boolean(post?.documents?.length) && (
            <div className="admin-report-media-block">
              <h4>Tài liệu đính kèm ({post.documents.length})</h4>
              <ul className="admin-report-attached-docs">
                {post.documents.map((doc) => {
                  const canViewAdminDocs = hasPermission(currentUser, ...sectionPermissions.documents)
                  const docTo = canViewAdminDocs ? `/admin/documents/${doc.id}` : `/documents/${doc.id}`
                  return (
                    <li key={doc.id}>
                      <span className="moderation-file-type-badge">{doc.fileType || 'FILE'}</span>
                      <div className="admin-report-attached-doc-info">
                        <b>{doc.title || doc.fileName}</b>
                        <small>{doc.fileName} · {TARGET_STATUS_LABELS[doc.status] || doc.status}</small>
                      </div>
                      {doc.id && (canViewAdminDocs || ['PUBLISHED', 'APPROVED'].includes(doc.status)) && (
                        <ReportNavLink
                          to={docTo}
                          newTab={!canViewAdminDocs}
                          className="admin-report-attached-doc-link"
                        >
                          <span>Mở tài liệu</span>
                          {!canViewAdminDocs && <ExternalLinkIcon size={12} />}
                        </ReportNavLink>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      )
    }

    if (detail.targetType === 'QUIZ') {
      const quiz = detail.quiz
      return (
        <div className="admin-report-target">
          <div className="admin-report-target__meta">
            <h3>{quiz?.title || detail.targetTitle}</h3>
            <dl className="admin-report-dl">
              <div><dt>Môn học</dt><dd>{quiz?.subjectCode ? `${quiz.subjectCode} · ${quiz.subjectName}` : '—'}</dd></div>
              <div><dt>Khoa</dt><dd>{quiz?.facultyName || '—'}</dd></div>
              <div><dt>Tác giả</dt><dd>{detail.targetAuthorName} ({detail.targetAuthorEmail})</dd></div>
              <div><dt>Độ khó</dt><dd>{QUIZ_DIFFICULTY_LABELS[quiz?.difficulty] || quiz?.difficulty || '—'}</dd></div>
              <div><dt>Quy mô</dt><dd className="tabular-nums">{quiz?.questionCount ?? 0} câu hỏi · {quiz?.attemptCount ?? 0} lượt làm</dd></div>
              <div><dt>Trạng thái hiện tại</dt><dd>{TARGET_STATUS_LABELS[quiz?.status || detail.targetStatus] || detail.targetStatus}</dd></div>
            </dl>
            {quiz?.description && (
              <p className="admin-report-target__desc">{quiz.description}</p>
            )}
            {quiz?.hiddenReason && (
              <p className="admin-report-muted">Lý do ẩn hiện tại: {quiz.hiddenReason}</p>
            )}
          </div>

          <div className="admin-report-media-block">
            <h4>Danh sách câu hỏi ({quiz?.questions?.length || 0})</h4>
            {quiz?.questions?.length ? (
              <ol className="admin-report-quiz-questions">
                {quiz.questions.map((question, qIndex) => (
                  <li key={question.id || qIndex} className="admin-report-quiz-question">
                    <div className="admin-report-quiz-question__head">
                      <strong>Câu {qIndex + 1}</strong>
                      <span>
                        {QUIZ_QUESTION_TYPE_LABELS[question.questionType] || question.questionType} · {question.points} điểm
                      </span>
                    </div>
                    <p className="admin-report-quiz-question__content">{question.content}</p>
                    {question.imageUrl && (
                      <figure className="admin-report-quiz-question__image">
                        <img
                          src={question.imageUrl}
                          alt={question.imageAlt || `Ảnh minh họa câu ${qIndex + 1}`}
                        />
                      </figure>
                    )}
                    <ul className="admin-report-quiz-options">
                      {(question.options || []).map((opt, optIdx) => (
                        <li
                          key={opt.id || optIdx}
                          className={opt.correct ? 'is-correct' : ''}
                        >
                          <span>{String.fromCharCode(65 + optIdx)}. {opt.content}</span>
                          {opt.correct && <b>Đáp án đúng</b>}
                        </li>
                      ))}
                    </ul>
                    {question.explanation && (
                      <p className="admin-report-quiz-question__exp">
                        <b>Giải thích:</b> {question.explanation}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="admin-report-muted">Bộ quiz chưa có câu hỏi nào.</p>
            )}
          </div>
        </div>
      )
    }

    if (detail.targetType === 'POST_COMMENT') {
      const pc = detail.postComment
      return (
        <div className="admin-report-target">
          <dl className="admin-report-dl">
            <div><dt>Tác giả bình luận</dt><dd>{detail.targetAuthorName} ({detail.targetAuthorEmail})</dd></div>
            <div><dt>Thời gian bình luận</dt><dd>{formatDateTime(pc?.createdAt)}</dd></div>
            <div><dt>Trạng thái hiện tại</dt><dd>{pc?.hidden ? 'Đã ẩn' : 'Đang hiển thị'}</dd></div>
          </dl>
          {pc?.postContent && (
            <blockquote className="admin-report-parent-quote">
              <small>Thuộc bài viết:</small>
              <p>{pc.postContent}</p>
            </blockquote>
          )}
          {pc?.parentContent && (
            <blockquote className="admin-report-parent-quote">
              <small>Trả lời bình luận của {pc.parentAuthorName || 'Thành viên'}:</small>
              <p>{pc.parentContent}</p>
            </blockquote>
          )}
          <article className="admin-report-content-box">
            <h4>Nội dung bình luận bị báo cáo</h4>
            <p>{pc?.content || detail.targetTitle}</p>
          </article>
          {pc?.hiddenReason && (
            <p className="admin-report-muted">Lý do ẩn hiện tại: {pc.hiddenReason}</p>
          )}
        </div>
      )
    }

    const comment = detail.comment
    return (
      <div className="admin-report-target">
        <dl className="admin-report-dl">
          <div><dt>Tác giả bình luận</dt><dd>{detail.targetAuthorName} ({detail.targetAuthorEmail})</dd></div>
          <div><dt>Thuộc tài liệu</dt><dd>{comment?.subjectCode ? `${comment.subjectCode} · ` : ''}{comment?.documentTitle || '—'}</dd></div>
          <div><dt>Thời gian bình luận</dt><dd>{formatDateTime(comment?.createdAt)}</dd></div>
          <div><dt>Trạng thái hiện tại</dt><dd>{comment?.hidden ? 'Đã ẩn' : 'Đang hiển thị'}</dd></div>
        </dl>
        {comment?.parentBody && (
          <blockquote className="admin-report-parent-quote">
            <small>Trả lời bình luận của {comment.parentAuthorName || 'Thành viên'}:</small>
            <p>{comment.parentBody}</p>
          </blockquote>
        )}
        <article className="admin-report-content-box">
          <h4>Nội dung bình luận bị báo cáo</h4>
          <p>{comment?.body || detail.targetTitle}</p>
        </article>
        {comment?.hiddenReason && (
          <p className="admin-report-muted">Lý do ẩn hiện tại: {comment.hiddenReason}</p>
        )}
      </div>
    )
  }

  return (
    <div className="admin-moderation admin-reports">
      {(busy || loading) && (
        <LoadingOverlay message={busy || 'Đang tải danh sách báo cáo vi phạm…'} />
      )}

      {!detail ? (
        <>
          <div className="admin-stats">
            <article className="admin-stat">
              <div>
                <p>Chờ xử lý</p>
                <strong className="tabular-nums">{formatStat(stats?.pending)}</strong>
              </div>
              <span className="admin-stat-icon moderation" aria-hidden="true">
                <AdminIcon name="reports" />
              </span>
            </article>
            <article className="admin-stat">
              <div>
                <p>Đang xem xét</p>
                <strong className="tabular-nums">{formatStat(stats?.inReview)}</strong>
              </div>
              <span className="admin-stat-icon subjects" aria-hidden="true">
                <AdminIcon name="postModeration" />
              </span>
            </article>
            <article className="admin-stat">
              <div>
                <p>Đã ẩn nội dung</p>
                <strong className="tabular-nums">{formatStat(stats?.resolved)}</strong>
              </div>
              <span className="admin-stat-icon documents" aria-hidden="true">
                <AdminIcon name="documents" />
              </span>
            </article>
            <article className="admin-stat">
              <div>
                <p>Đã từ chối</p>
                <strong className="tabular-nums">{formatStat(stats?.dismissed)}</strong>
              </div>
              <span className="admin-stat-icon faculties" aria-hidden="true">
                <AdminIcon name="overview" />
              </span>
            </article>
          </div>

          <div className="admin-toolbar">
            <label className="admin-search">
              <AdminIcon name="search" />
              <input
                aria-label="Tìm kiếm báo cáo vi phạm"
                placeholder="Tìm theo tiêu đề, nội dung hoặc người báo cáo…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setPage(0)
                }}
              />
            </label>
            <select
              aria-label="Lọc loại nội dung"
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(event.target.value)
                setPage(0)
              }}
            >
              <option value="">Tất cả loại</option>
              <option value="DOCUMENT">Tài liệu ({formatStat(stats?.documentCount)})</option>
              <option value="POST">Bài viết ({formatStat(stats?.postCount)})</option>
              <option value="COMMENT">Bình luận tài liệu ({formatStat(stats?.commentCount)})</option>
              <option value="POST_COMMENT">Bình luận bài viết ({formatStat(stats?.postCommentCount)})</option>
              <option value="QUIZ">Bộ quiz ({formatStat(stats?.quizCount)})</option>
            </select>
            <select
              aria-label="Lọc trạng thái báo cáo"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value)
                setPage(0)
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="PENDING">Chờ xử lý ({formatStat(stats?.pending)})</option>
              <option value="IN_REVIEW">Đang xem xét ({formatStat(stats?.inReview)})</option>
              <option value="RESOLVED">Đã ẩn nội dung ({formatStat(stats?.resolved)})</option>
              <option value="DISMISSED">Đã từ chối ({formatStat(stats?.dismissed)})</option>
            </select>
            <select
              aria-label="Lọc lý do báo cáo"
              value={reasonFilter}
              onChange={(event) => {
                setReasonFilter(event.target.value)
                setPage(0)
              }}
            >
              <option value="">Tất cả lý do</option>
              {REPORT_REASONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <button type="button" onClick={resetFilters}>
              Đặt lại
            </button>
          </div>

          {notice && (
            <p className="admin-success" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p className="admin-error" role="alert">
              {error}{' '}
              <button type="button" onClick={() => setReload((v) => v + 1)}>
                Thử lại
              </button>
            </p>
          )}

          <section className="admin-table-panel">
            <div className="admin-table-title">
              <h2>Danh sách báo cáo vi phạm</h2>
              <span className="tabular-nums">
                {loading ? 'Đang tải…' : `${formatStat(total)} báo cáo`}
              </span>
            </div>
            <div className="admin-table-scroll">
              <table className="admin-moderation-table is-management">
                <thead>
                  <tr>
                    <th>LOẠI</th>
                    <th>NỘI DUNG BỊ BÁO CÁO</th>
                    <th>LÝ DO</th>
                    <th>NGƯỜI BÁO CÁO</th>
                    <th>TRẠNG THÁI</th>
                    <th>THỜI GIAN</th>
                    <th>THAO TÁC</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.length ? (
                    reports.map((item) => {
                      const statusMeta = REPORT_STATUS_META[item.status] || REPORT_STATUS_META.PENDING
                      const isOpen = ['PENDING', 'IN_REVIEW'].includes(item.status)
                      return (
                        <tr key={item.id}>
                          <td>
                            <span className={`moderation-file-type-badge report-type-${String(item.targetType).toLowerCase()}`}>
                              {TARGET_BADGE_LABELS[item.targetType] || item.targetType}
                            </span>
                          </td>
                          <td>
                            <div className="admin-report-cell">
                              <b>{item.targetTitle}</b>
                              <small>{item.targetContext}</small>
                              {item.openReportCount > 1 && (
                                <span className="admin-report-cluster-badge">
                                  {item.openReportCount} báo cáo đang chờ
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="admin-report-reason-cell">
                              <b>{REPORT_REASON_LABELS[item.reason] || item.reason}</b>
                              {item.description && <small>{item.description}</small>}
                            </div>
                          </td>
                          <td>
                            <div className="moderation-uploader">
                              <b>{item.reporterName}</b>
                              <small>{item.reporterEmail}</small>
                            </div>
                          </td>
                          <td>
                            <span className={`moderation-pill status-${statusMeta.key}`}>
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="tabular-nums">{formatDateTime(item.createdAt)}</td>
                          <td>
                            <button
                              type="button"
                              className="moderation-action"
                              onClick={() => openDetail(item)}
                            >
                              {isOpen ? 'Xem & xử lý' : 'Chi tiết'}
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="admin-empty">
                        Không có báo cáo vi phạm nào phù hợp bộ lọc hiện tại.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination page={page} total={total} size={10} onChange={setPage} />
          </section>
        </>
      ) : (
        <section className="admin-report-detail" aria-label="Chi tiết báo cáo vi phạm">
          <div className="admin-report-detail__topbar">
            <button
              type="button"
              className="admin-report-back"
              onClick={() => setDetail(null)}
            >
              <AdminIcon name="arrow" />
              <span>Quay lại danh sách</span>
            </button>
            <div className="admin-report-detail__badges">
              <span className={`moderation-file-type-badge report-type-${String(detail.targetType).toLowerCase()}`}>
                {TARGET_TYPE_LABELS[detail.targetType] || detail.targetType}
              </span>
              <span className={`moderation-pill status-${detailStatusMeta.key}`}>
                {detailStatusMeta.label}
              </span>
            </div>
          </div>

          {notice && (
            <p className="admin-success" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p className="admin-error" role="alert">
              {error}
            </p>
          )}

          <div className="admin-report-detail__grid">
            <section className="admin-panel admin-report-detail__left">
              <div className="admin-report-target-head">
                <h2>Nội dung bị báo cáo</h2>
                {getTargetLinks(detail, currentUser).length > 0 && (
                  <div className="admin-report-target-links">
                    {getTargetLinks(detail, currentUser).map((link) => (
                      <ReportNavLink
                        key={link.to}
                        to={link.to}
                        newTab={link.newTab}
                        className={`admin-report-target-link${link.primary ? ' is-primary' : ''}`}
                      >
                        <span>{link.label}</span>
                        {link.newTab && <ExternalLinkIcon size={13} />}
                      </ReportNavLink>
                    ))}
                  </div>
                )}
              </div>
              {renderTargetPreview()}
            </section>

            <aside className="admin-report-detail__right">
              <section className="admin-panel">
                <h2>Thông tin báo cáo</h2>
                <dl className="admin-report-dl">
                  <div><dt>Lý do</dt><dd><strong>{REPORT_REASON_LABELS[detail.reason] || detail.reason}</strong></dd></div>
                  <div><dt>Người báo cáo</dt><dd>{detail.reporterName} ({detail.reporterEmail})</dd></div>
                  <div><dt>Thời gian gửi</dt><dd>{formatDateTime(detail.createdAt)}</dd></div>
                  <div><dt>Báo cáo mở cùng nội dung</dt><dd className="tabular-nums">{formatStat(detail.openReportCount)}</dd></div>
                </dl>
                <div className="admin-report-description">
                  <span>Mô tả từ người báo cáo</span>
                  <p>{detail.description || 'Người báo cáo không nhập mô tả bổ sung.'}</p>
                </div>
              </section>

              {Boolean(detail.relatedOpenReports?.length) && (
                <section className="admin-panel">
                  <h3>Báo cáo đang chờ khác ({detail.relatedOpenReports.length})</h3>
                  <ul className="admin-report-related-list">
                    {detail.relatedOpenReports.map((other) => (
                      <li key={other.id}>
                        <div>
                          <strong>{REPORT_REASON_LABELS[other.reason] || other.reason}</strong>
                          <small>{other.reporterName} · {formatDateTime(other.createdAt)}</small>
                        </div>
                        {other.description && <p>{other.description}</p>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="admin-panel">
                <h2>Quyết định xử lý</h2>
                {isOpenReport ? (
                  <div className="admin-report-decisions">
                    {detail.status === 'PENDING' && canReview && (
                      <button
                        type="button"
                        className="admin-report-btn-secondary"
                        disabled={Boolean(busy)}
                        onClick={handleStartReview}
                      >
                        Đánh dấu đang xem xét
                      </button>
                    )}
                    {canResolve ? (
                      <div className="admin-report-decision-pair">
                        <button
                          type="button"
                          className="admin-report-btn-danger"
                          disabled={Boolean(busy)}
                          onClick={() => openDecisionModal('HIDE_TARGET')}
                        >
                          Xác nhận ẩn {targetLabelLower}
                        </button>
                        <button
                          type="button"
                          className="admin-report-btn-secondary"
                          disabled={Boolean(busy)}
                          onClick={() => openDecisionModal('DISMISS')}
                        >
                          Từ chối báo cáo
                        </button>
                      </div>
                    ) : (
                      <p className="admin-report-muted">
                        Tài khoản của bạn chỉ có quyền xem hoặc đánh dấu xem xét, không có quyền ra quyết định xử lý báo cáo.
                      </p>
                    )}
                  </div>
                ) : (
                  <dl className="admin-report-dl">
                    <div>
                      <dt>Kết quả</dt>
                      <dd>
                        <strong>
                          {detail.resolutionAction === 'HIDE_TARGET'
                            ? `Đã xác nhận & ẩn ${targetLabelLower}`
                            : 'Đã từ chối báo cáo'}
                        </strong>
                      </dd>
                    </div>
                    <div><dt>Người xử lý</dt><dd>{detail.reviewerName || '—'}</dd></div>
                    <div><dt>Thời gian xử lý</dt><dd>{formatDateTime(detail.reviewedAt)}</dd></div>
                    <div><dt>Ghi chú xử lý</dt><dd>{detail.resolutionNote || '—'}</dd></div>
                  </dl>
                )}
                {!isOpenReport && canRestoreTarget && detail.targetStatus === 'HIDDEN' && (
                  <div className="admin-report-restore-box">
                    <button
                      type="button"
                      className="admin-report-btn-secondary"
                      disabled={Boolean(busy)}
                      onClick={() => {
                        setRestoreReason('')
                        setRestoreError('')
                        setRestoreModalOpen(true)
                      }}
                    >
                      Khôi phục hiển thị {targetLabelLower}
                    </button>
                  </div>
                )}
              </section>
            </aside>
          </div>
        </section>
      )}

      {decisionModal && (
        <Modal
          title={
            decisionModal.action === 'HIDE_TARGET'
              ? `Xác nhận ẩn ${targetLabelLower}`
              : 'Từ chối báo cáo vi phạm'
          }
          onClose={() => setDecisionModal(null)}
          busy={Boolean(busy)}
        >
          <form className="moderation-reject-form" onSubmit={submitDecision}>
            <p>
              {decisionModal.action === 'HIDE_TARGET'
                ? `Hành động này sẽ ẩn ${targetLabelLower} khỏi hệ thống công khai và đánh dấu báo cáo là đã xử lý.`
                : `Nội dung ${targetLabelLower} sẽ tiếp tục hiển thị và báo cáo này được đánh dấu là đã từ chối.`}
            </p>
            <label htmlFor="report-resolution-note">
              Ghi chú xử lý <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="report-resolution-note"
              autoFocus
              rows={4}
              maxLength={1000}
              value={resolutionNote}
              onChange={(event) => {
                setResolutionNote(event.target.value)
                if (noteError) setNoteError('')
              }}
              aria-invalid={Boolean(noteError)}
              placeholder={
                decisionModal.action === 'HIDE_TARGET'
                  ? 'Nhập lý do xác nhận vi phạm và ẩn nội dung…'
                  : 'Nhập lý do từ chối báo cáo…'
              }
            />
            <div className="moderation-reject-meta">
              <small>Ghi chú được lưu trong lịch sử xử lý nội bộ.</small>
              <small>{resolutionNote.length}/1000</small>
            </div>
            {decisionModal.action === 'HIDE_TARGET' && Boolean(detail?.relatedOpenReports?.length) && (
              <label className="admin-report-checkbox">
                <input
                  type="checkbox"
                  checked={closeOtherOpenReports}
                  onChange={(event) => setCloseOtherOpenReports(event.target.checked)}
                />
                <span>
                  Đồng thời đóng {detail.relatedOpenReports.length} báo cáo đang chờ khác của nội dung này
                </span>
              </label>
            )}
            {noteError && (
              <p className="moderation-reject-error" role="alert">
                {noteError}
              </p>
            )}
            <div className="admin-modal-actions">
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => setDecisionModal(null)}
              >
                Hủy
              </button>
              <button
                type="submit"
                className={decisionModal.action === 'HIDE_TARGET' ? 'moderation-confirm-reject' : 'admin-primary'}
                disabled={Boolean(busy) || !resolutionNote.trim()}
              >
                {decisionModal.action === 'HIDE_TARGET' ? 'Xác nhận ẩn' : 'Xác nhận từ chối'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {restoreModalOpen && detail && (
        <Modal
          title={`Khôi phục hiển thị ${targetLabelLower}`}
          onClose={() => setRestoreModalOpen(false)}
          busy={Boolean(busy)}
        >
          <form className="moderation-reject-form" onSubmit={submitRestore}>
            <p>
              Nội dung {targetLabelLower} sẽ được hiển thị lại công khai và tác giả sẽ nhận được thông báo.
            </p>
            <label htmlFor="report-restore-reason">
              Lý do khôi phục <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="report-restore-reason"
              autoFocus
              rows={3}
              maxLength={1000}
              value={restoreReason}
              onChange={(event) => {
                setRestoreReason(event.target.value)
                if (restoreError) setRestoreError('')
              }}
              placeholder="Nhập lý do khôi phục hiển thị…"
            />
            {restoreError && (
              <p className="moderation-reject-error" role="alert">
                {restoreError}
              </p>
            )}
            <div className="admin-modal-actions">
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => setRestoreModalOpen(false)}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="admin-primary"
                disabled={Boolean(busy) || !restoreReason.trim()}
              >
                Xác nhận khôi phục
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
