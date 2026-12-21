import AdminBreadcrumbs from '../components/AdminBreadcrumbs'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import AiModerationPanel from '../components/AiModerationPanel'
import { Modal } from '../components/AdminUi'
import Toast, { useToast } from '../components/Toast'
import { REPORT_REASON_LABELS } from '../services/reportApi'
import { getModerationPost, getPostAiModeration, getAdminPostHistory,
  getAdminPostReports, getAdminPostReportCount, getPostAiReport,
  getPostAttachmentPreview, getPostAttachmentContent, moderatePost } from '../services/adminApi'
import { postStatus } from './AdminPostsPage'
import '../styles/admin-post-detail.css'

const dateTime = (value) => value ? new Date(value).toLocaleString('vi-VN') : '—'
const visibility = { PUBLIC: 'Công khai', FRIENDS: 'Bạn bè', PRIVATE: 'Riêng tư', FOLLOWERS: 'Người theo dõi' }
const reportStatuses = { PENDING: 'Chờ xử lý', IN_REVIEW: 'Đang xem xét', RESOLVED: 'Đã xử lý', DISMISSED: 'Đã bỏ qua' }
const activityLabels = { CREATED: 'Tạo bài viết', UPDATED: 'Cập nhật bài viết', ATTACHMENTS_CHANGED: 'Thay đổi tài liệu đính kèm', SUBMITTED: 'Gửi kiểm duyệt',
  AI_ANALYZED: 'Phân tích AI', DECISION: 'Quyết định thành phần', APPROVED: 'Phê duyệt bài viết',
  REJECTED: 'Từ chối bài viết', HIDDEN: 'Ẩn bài viết', RESTORED: 'Khôi phục hiển thị',
  COMMENT_HIDDEN: 'Ẩn bình luận', COMMENT_RESTORED: 'Khôi phục bình luận',
  DOCUMENT_APPROVED: 'Phê duyệt tài liệu', DOCUMENT_REJECTED: 'Từ chối tài liệu' }
const decisionLabels = { ACCEPTED: 'Chấp nhận', REJECTED: 'Từ chối', APPROVED: 'Đã duyệt', PENDING: 'Chờ duyệt' }

function Card({ title, children, wide = false, className = '' }) {
  return <section className={`admin-post-card${wide ? ' is-wide' : ''} ${className}`}><h2>{title}</h2>{children}</section>
}
function Field({ label, value }) {
  if (value == null || value === '' || value === '—') return null
  return <div className="admin-post-field"><dt>{label}</dt><dd>{value == null || value === '' ? '—' : value}</dd></div>
}
function Skeleton({ tab = 'overview' }) {
  return <div className={`admin-post-skeleton admin-post-skeleton--${tab}`} role="status" aria-label="Đang tải bài viết">
    {Array.from({ length: tab === 'overview' ? 4 : 3 }, (_, index) => <span key={index} />)}
  </div>
}

function AiReportDetails({ report, postId, documents = [] }) {
  const content = report?.contentResult
    ? { ...report, ...report.contentResult, documents: [] }
    : report ? { ...report, documents: [] } : null
  return <div className="admin-post-ai-details"><section><h3>{report && !report.contentResult
    ? 'Báo cáo AI tổng hợp trước đây' : 'Nội dung bài viết'}</h3><AiModerationPanel kind="post" targetId={postId} reportData={content} /></section>
    {report?.documents?.map((item) => {
      const title = documents.find((document) => document.documentVersionId === item.documentVersionId)?.title
        || 'Tài liệu đính kèm'
      return <section key={item.documentVersionId}><h3>{title}</h3><AiModerationPanel kind="document"
        targetId={item.documentVersionId} reportData={{ ...report, ...item, documents: [] }} /></section>
    })}</div>
}

export default function AdminPostDetailPage({ id, onBack, onReview, permissions = {} }) {
  const [post, setPost] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [tab, setTab] = useState('overview')
  const [ai, setAi] = useState(undefined)
  const [aiError, setAiError] = useState('')
  const [history, setHistory] = useState(null)
  const [historyError, setHistoryError] = useState('')
  const [reports, setReports] = useState(null)
  const [reportsError, setReportsError] = useState('')
  const [reportCount, setReportCount] = useState(null)
  const [preview, setPreview] = useState(null)
  const previewRef = useRef(null)
  const [previewBusy, setPreviewBusy] = useState('')
  const [previewError, setPreviewError] = useState('')
  const [downloadBusy, setDownloadBusy] = useState('')
  const [zoomImage, setZoomImage] = useState('')
  const [aiModal, setAiModal] = useState(false)
  const [historicalId, setHistoricalId] = useState('')
  const [historicalReports, setHistoricalReports] = useState({})
  const [historicalError, setHistoricalError] = useState('')
  const [visibilityDialog, setVisibilityDialog] = useState('')
  const [reason, setReason] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const { toast, notify, dismiss } = useToast()
  const canReview = permissions.canApprove || permissions.canReject

  useEffect(() => {
    let active = true
    setLoading(true)
    getModerationPost(id).then((response) => { if (active) { setPost(response.result); setError(''); setLoading(false) } })
      .catch((failure) => { if (active) { setError(failure.message || 'Không thể tải bài viết.'); setLoading(false) } })
    return () => { active = false }
  }, [id, retry])
  useEffect(() => {
    let active = true
    setAi(undefined)
    getPostAiModeration(id).then((response) => { if (active) { setAi(response.result || null); setAiError('') } })
      .catch((failure) => { if (active) { setAi(null); setAiError(failure.message || 'Không thể tải AI.') } })
    return () => { active = false }
  }, [id, retry])
  useEffect(() => {
    if (!post?.everPublished || !permissions.canSeeReports) return undefined
    let active = true
    getAdminPostReportCount(id).then((response) => { if (active) setReportCount(response.result ?? 0) })
      .catch(() => { if (active) setReportCount('—') })
    return () => { active = false }
  }, [id, post?.everPublished, permissions.canSeeReports, retry])
  useEffect(() => {
    if (tab !== 'history' || history !== null) return undefined
    let active = true
    getAdminPostHistory(id).then((response) => { if (active) { setHistory(response.result || []); setHistoryError('') } })
      .catch((failure) => { if (active) setHistoryError(failure.message || 'Không thể tải lịch sử.') })
    return () => { active = false }
  }, [tab, history, id, retry])
  useEffect(() => {
    if (tab !== 'reports' || reports !== null || !permissions.canSeeReports) return undefined
    let active = true
    getAdminPostReports(id).then((response) => { if (active) { setReports(response.result || []); setReportsError('') } })
      .catch((failure) => { if (active) setReportsError(failure.message || 'Không thể tải báo cáo.') })
    return () => { active = false }
  }, [tab, reports, id, permissions.canSeeReports, retry])
  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current) }, [id])

  const openPreview = async (documentId) => {
    if (previewRef.current) { URL.revokeObjectURL(previewRef.current); previewRef.current = null }
    setPreview(null)
    setPreviewError('')
    setPreviewBusy(documentId)
    try {
      const blob = await getPostAttachmentPreview(id, documentId)
      if (!blob.size) throw new Error('Bản xem trước chưa sẵn sàng.')
      const url = URL.createObjectURL(blob)
      previewRef.current = url
      setPreview({ documentId, url })
    } catch (failure) { setPreviewError(failure.message || 'Không thể mở tệp.') }
    finally { setPreviewBusy('') }
  }
  const download = async (document) => {
    setDownloadBusy(document.id)
    setActionError('')
    try {
      const blob = await getPostAttachmentContent(id, document.id)
      const url = URL.createObjectURL(blob)
      const anchor = window.document.createElement('a')
      anchor.href = url
      anchor.download = document.fileName || 'tai-lieu'
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (failure) { setActionError(failure.message || 'Không thể tải tệp.') }
    finally { setDownloadBusy('') }
  }
  const changeVisibility = async (event) => {
    event.preventDefault()
    if (!reason.trim()) return
    setActionBusy(true)
    setActionError('')
    try {
      await moderatePost(id, visibilityDialog, reason.trim(), post.versionId)
      notify(visibilityDialog === 'HIDDEN' ? 'Đã ẩn bài viết.' : 'Đã khôi phục hiển thị bài viết.')
      setVisibilityDialog('')
      setReason('')
      setHistory(null)
      setRetry((value) => value + 1)
    } catch (failure) { setActionError(failure.message || 'Không thể đổi trạng thái bài viết.') }
    finally { setActionBusy(false) }
  }
  const openHistorical = async (reportId) => {
    setHistoricalId(reportId)
    setHistoricalError('')
    if (historicalReports[reportId]) return
    try {
      const response = await getPostAiReport(id, reportId)
      setHistoricalReports((current) => ({ ...current, [reportId]: response.result }))
    } catch (failure) { setHistoricalError(failure.message || 'Không thể tải kết quả AI.') }
  }

  if (loading) return <Skeleton />
  if (error || !post) return <div className="admin-post-detail"><p role="alert" className="admin-error">{error || 'Không tìm thấy bài viết.'}</p><button onClick={() => setRetry((value) => value + 1)}>Thử lại</button><button onClick={onBack}>Quay lại</button></div>
  const status = postStatus(post)
  const showReview = post.versionStatus === 'PENDING' && canReview
  const showAiTab = ['PENDING', 'REJECTED'].includes(post.versionStatus)
  const showSocial = post.everPublished
  const tabs = [['overview', 'Tổng quan'], ['content', 'Nội dung'], ...(showAiTab ? [['ai', 'Kiểm duyệt AI']] : []),
    ['history', 'Lịch sử'],
    ...(showSocial && permissions.canSeeReports ? [['reports', 'Báo cáo vi phạm']] : [])]
  const currentDecision = (key) => post.decisions?.find((item) => item.targetKey === key)
  const allHistory = history || []

  return <div className="admin-post-detail">
    <Toast toast={toast} onDismiss={dismiss} />
    <header className="admin-post-detail__header"><AdminBreadcrumbs kind="post" /><div className="admin-post-detail__headline"><span className="admin-post-avatar" aria-hidden="true">{(post.authorName || 'U')[0].toUpperCase()}</span><div><h1>{post.authorName || 'Người dùng EduShare'}</h1><small>{dateTime(post.createdAt)}</small></div><span className={`moderation-pill status-${status.key}`}>{status.label}</span></div><div className="admin-post-detail__actions">{post.status === 'PUBLISHED' && post.visibility === 'PUBLIC' && <Link className="admin-post-view-link" to={`/feed?postId=${encodeURIComponent(id)}`}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg><span>Xem bài viết</span></Link>}{showReview && <button className="admin-primary" type="button" onClick={() => onReview(id)}>Kiểm duyệt</button>}{permissions.canHide && (post.status === 'PUBLISHED' || (post.status === 'HIDDEN' && post.everPublished)) && <details className="admin-document-menu"><summary title="Thao tác quản lý" aria-label="Thao tác quản lý">⋯</summary><div>{post.status === 'PUBLISHED' ? <button type="button" onClick={() => setVisibilityDialog('HIDDEN')}>Ẩn bài viết</button> : <button type="button" onClick={() => setVisibilityDialog('RESTORED')}>Khôi phục hiển thị</button>}</div></details>}</div></header>
    <nav className="admin-document-detail__tabs" role="tablist" aria-label="Chi tiết bài viết">{tabs.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>{label}</button>)}</nav>
    {actionError && !visibilityDialog && <p className="admin-error" role="alert">{actionError}</p>}
    <div className="admin-post-detail__body" role="tabpanel">
      {tab === 'overview' && <div className="admin-post-detail-grid">
        <Card title="Thông tin bài viết" wide><dl className="admin-post-fields"><Field label="Phạm vi" value={visibility[post.visibility] || post.visibility} /><Field label="Ngày tạo" value={post.createdAt ? dateTime(post.createdAt) : null} /><Field label="Cập nhật" value={post.updatedAt ? dateTime(post.updatedAt) : null} /><Field label="Tóm tắt" value={post.content?.trim()?.slice(0, 260)} /><Field label="Đính kèm" value={(post.images?.length || 0) + (post.documents?.length || 0) > 0 ? `${post.images?.length || 0} ảnh · ${post.documents?.length || 0} tài liệu` : null} /></dl></Card>
        <Card title="Người đăng"><div className="admin-post-author"><span className="admin-post-avatar">{(post.authorName || 'U')[0].toUpperCase()}</span><div><strong>{post.authorName}</strong><small>{post.authorEmail}</small></div></div><dl className="admin-post-fields"><Field label="Khoa" value={post.authorFacultyName} /><Field label="Ngành" value={post.authorMajorName} /></dl></Card>
        <Card title="Thông tin kiểm duyệt"><dl className="admin-post-fields"><Field label="Trạng thái" value={status.label} />{post.reviewedAt && <Field label="Người kiểm duyệt" value={post.reviewedBy} />}{post.reviewedAt && <Field label="Thời gian" value={dateTime(post.reviewedAt)} />}{post.versionStatus === 'REJECTED' && <Field label="Lý do từ chối" value={post.rejectionReason} />}{ai?.contentResult?.summary && <Field label="Kết quả AI" value={ai.contentResult.summary} />}{post.documents?.length > 0 && <Field label="Tài liệu đính kèm" value={post.documents.map((document) => `${document.title}: ${decisionLabels[currentDecision(`DOCUMENT:${document.id}`)?.decision] || decisionLabels[document.status] || document.status}`).join('; ')} />}</dl>{aiError && <p className="admin-error" role="alert">{aiError}</p>}{post.versionStatus === 'APPROVED' && ai && <button type="button" onClick={() => setAiModal(true)}>Xem kết quả phân tích AI</button>}</Card>
        {showSocial && <Card title="Thống kê tương tác" wide className="admin-post-stats"><dl className="admin-post-fields"><Field label="Lượt xem" value={post.viewCount || 0} /><Field label="Lượt thích" value={post.reactionCount || 0} /><Field label="Bình luận" value={post.commentCount || 0} /><Field label="Lượt chia sẻ" value={post.shareCount || 0} />{permissions.canSeeReports && <Field label="Báo cáo vi phạm" value={reportCount == null ? 'Đang tải…' : reportCount} />}</dl></Card>}
      </div>}
      {tab === 'content' && <div className="admin-post-content"><Card title="Nội dung bài viết" wide><div className="admin-post-author"><span className="admin-post-avatar">{(post.authorName || 'U')[0].toUpperCase()}</span><div><strong>{post.authorName}</strong><small>{dateTime(post.createdAt)}</small></div></div><p className="admin-post-content__text">{post.content || 'Bài viết không có văn bản.'}</p>{post.images?.length > 0 && <div className="admin-post-content__images">{post.images.map((image, index) => <button key={image.id} type="button" onClick={() => setZoomImage(image.imageUrl)} aria-label={`Phóng to ảnh ${index + 1}`}><img src={image.imageUrl} alt={`Ảnh đính kèm ${index + 1}`} loading="lazy" /></button>)}</div>}</Card>{post.documents?.length > 0 && <Card title="Tài liệu đính kèm" wide><div className="admin-post-attachments">{post.documents.map((document) => <article key={document.id}><div><strong>{document.title || document.fileName}</strong><small>{document.fileType || 'FILE'} · {decisionLabels[document.status] || document.status || 'Chưa rõ'}</small></div><div><button type="button" onClick={() => openPreview(document.id)} disabled={previewBusy === document.id}>{previewBusy === document.id ? 'Đang mở…' : 'Xem trước'}</button><button type="button" onClick={() => download(document)} disabled={downloadBusy === document.id}>{downloadBusy === document.id ? 'Đang tải…' : 'Tải xuống'}</button>{permissions.canViewDocuments && <Link to={`/admin/documents/${document.id}`}>Chi tiết</Link>}</div></article>)}</div>{previewError && <p role="alert" className="admin-error">{previewError}</p>}{preview && <iframe className="admin-post-content__preview" title="Xem trước tài liệu đính kèm" src={preview.url} />}</Card>}</div>}
      {tab === 'ai' && (ai === undefined ? <Skeleton tab="ai" /> : aiError ? <p role="alert" className="admin-error">{aiError}</p> : <AiReportDetails report={ai} postId={id} documents={post.documents} />)}
      {tab === 'history' && <div className="admin-post-history">{historyError ? <p role="alert" className="admin-error">{historyError} <button onClick={() => { setHistoryError(''); setRetry((value) => value + 1) }}>Thử lại</button></p> : history === null ? <Skeleton tab="history" /> : allHistory.length ? <ol className="admin-document-timeline">{allHistory.map((item) => <li key={item.id}><span className="admin-document-timeline__dot" /><div><time>{dateTime(item.createdAt)}</time><strong>{activityLabels[item.action] || item.action}</strong><small>{item.actorName || 'Hệ thống'} · {item.targetKey?.startsWith('DOCUMENT:') ? `Tài liệu ${item.targetKey.slice(9)}` : 'Bài viết'}</small>{item.previousStatus && <small>{item.previousStatus} → {item.newStatus}</small>}{item.reason && <p>{item.reason}</p>}{item.aiReportId && <button type="button" onClick={() => openHistorical(item.aiReportId)}>Xem kết quả AI</button>}</div></li>)}</ol> : <p className="admin-post-empty">Chưa có lịch sử hoạt động.</p>}</div>}
      {tab === 'reports' && (reportsError ? <p role="alert" className="admin-error">{reportsError} <button onClick={() => { setReportsError(''); setRetry((value) => value + 1) }}>Thử lại</button></p> : reports === null ? <Skeleton tab="reports" /> : reports.length ? <div className="admin-document-reports">{reports.map((item) => <article key={item.id}><div><strong>{REPORT_REASON_LABELS[item.reason] || item.reason}</strong><span>{reportStatuses[item.status] || item.status}</span></div><p>{item.description || 'Không có mô tả.'}</p><small>{item.reporterName || item.reporterEmail} · {dateTime(item.createdAt)}</small><Link to={`/admin/reports/${item.id}`} className="admin-document-reports__item-link">Mở báo cáo này →</Link></article>)}<Link to="/admin/reports" className="admin-document-reports__link">Đi đến danh sách báo cáo →</Link></div> : <p className="admin-post-empty">Bài viết chưa có báo cáo vi phạm.</p>)}
    </div>
    {zoomImage && <Modal title="Ảnh đính kèm" className="admin-post-image-modal" onClose={() => setZoomImage('')}><div className="admin-post-image-modal__body"><img className="admin-post-zoom" src={zoomImage} alt="Ảnh đính kèm phóng to" /></div></Modal>}
    {aiModal && <Modal title="Kết quả phân tích AI" onClose={() => setAiModal(false)}><AiReportDetails report={ai} postId={id} documents={post.documents} /></Modal>}
    {historicalId && <Modal title="Kết quả phân tích AI đã lưu" onClose={() => setHistoricalId('')}>{historicalError ? <p role="alert" className="admin-error">{historicalError}</p> : !historicalReports[historicalId] ? <Skeleton tab="ai" /> : historicalReports[historicalId].targetType === 'DOCUMENT' ? <AiModerationPanel kind="document" targetId={id} reportData={historicalReports[historicalId]} /> : <AiReportDetails report={historicalReports[historicalId]} postId={id} documents={post.documents} />}</Modal>}
    {visibilityDialog && <Modal title={visibilityDialog === 'HIDDEN' ? 'Ẩn bài viết' : 'Khôi phục hiển thị'} onClose={() => setVisibilityDialog('')} busy={actionBusy}><form className="admin-post-action-form" onSubmit={changeVisibility}><p>{visibilityDialog === 'HIDDEN' ? 'Bài viết sẽ không còn hiển thị công khai.' : 'Bài viết sẽ hiển thị lại trên bảng tin.'} Lý do được lưu vào lịch sử.</p><label htmlFor="admin-post-hide-reason">{visibilityDialog === 'HIDDEN' ? 'Lý do ẩn' : 'Lý do khôi phục'}</label><textarea id="admin-post-hide-reason" value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} />{actionError && <p role="alert" className="admin-error">{actionError}</p>}<div><button type="button" onClick={() => setVisibilityDialog('')} disabled={actionBusy}>Hủy</button><button className="admin-primary" type="submit" disabled={actionBusy || !reason.trim()}>{visibilityDialog === 'HIDDEN' ? 'Xác nhận ẩn' : 'Xác nhận khôi phục'}</button></div></form></Modal>}
  </div>
}
