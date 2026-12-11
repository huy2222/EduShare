import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import AiModerationPanel from '../components/AiModerationPanel'
import { Modal } from '../components/AdminUi'
import { REPORT_REASON_LABELS } from '../services/reportApi'
import {
  getAdminDocumentHistory, getAdminDocumentReportCount, getAdminDocumentReports,
  getAdminDocumentVersions, getDocumentAiModeration, getModerationDocument,
  getModerationDocumentContent, getModerationDocumentPreview, moderateDocument,
} from '../services/adminApi'
import '../styles/admin-document-detail.css'

const statusLabels = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', HIDDEN: 'Đã ẩn', DELETED: 'Đã xóa', ARCHIVED: 'Đã lưu trữ' }
const typeLabels = { LECTURE_NOTE: 'Bài giảng', TEXTBOOK: 'Giáo trình', COURSE_OUTLINE: 'Đề cương', REFERENCE: 'Tham khảo', EXAM: 'Đề thi', SOLUTION: 'Đáp án', ASSIGNMENT: 'Bài tập', PROJECT: 'Đồ án', SUMMARY: 'Tóm tắt', OTHER: 'Khác' }
const activityLabels = { UPLOADED: 'Đã tải lên', UPDATED: 'Đã cập nhật', PENDING_REVIEW: 'Đã gửi kiểm duyệt', AI_ANALYZED: 'AI hoàn tất phân tích', APPROVED: 'Đã phê duyệt', REJECTED: 'Đã từ chối', HIDDEN: 'Đã ẩn', RESTORED: 'Đã khôi phục hiển thị' }
const riskLabels = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao', UNKNOWN: 'Chưa xác định' }
const reportStatuses = { PENDING: 'Chờ xử lý', IN_REVIEW: 'Đang xem xét', RESOLVED: 'Đã xử lý', DISMISSED: 'Đã bỏ qua' }
const dateTime = (value) => value ? new Date(value).toLocaleString('vi-VN') : '—'
const fileSize = (value) => value == null ? '—' : value < 1024 ? `${value} B` : value < 1024 ** 2 ? `${(value / 1024).toFixed(1)} KB` : `${(value / 1024 ** 2).toFixed(1)} MB`

function InfoCard({ title, children, className = '' }) {
  return <section className={`admin-document-card ${className}`}><h2>{title}</h2>{children}</section>
}

function Field({ label, value }) {
  return <div className="admin-document-field"><dt>{label}</dt><dd>{value == null || value === '' ? '—' : value}</dd></div>
}

function DetailSkeleton() {
  return <div className="admin-document-detail" role="status" aria-label="Đang tải chi tiết tài liệu">
    <div className="admin-document-detail-skeleton admin-document-detail-skeleton--header" />
    <div className="admin-document-detail-skeleton admin-document-detail-skeleton--tabs" />
    <div className="admin-document-detail-grid">{Array.from({ length: 4 }, (_, index) =>
      <div className="admin-document-detail-skeleton admin-document-detail-skeleton--card" key={index} />)}</div>
  </div>
}

function TabSkeleton({ kind }) {
  const count = kind === 'history' ? 4 : kind === 'reports' ? 3 : 2
  return <div className={`admin-document-tab-skeleton admin-document-tab-skeleton--${kind}`} role="status" aria-label={kind === 'history' ? 'Đang tải lịch sử' : kind === 'reports' ? 'Đang tải báo cáo' : 'Đang tải kết quả AI'}>
    {Array.from({ length: count }, (_, index) => <div className="admin-document-detail-skeleton" key={index} />)}
  </div>
}

function Overview({ document, version, ai, aiLoading, aiError, reportCount, canSeeReports, hiddenEvent, onPreview, onDownload, downloadBusy }) {
  const reviewer = version?.reviewedBy
  const reviewedAt = version?.reviewedAt
  const rejectionReason = version?.rejectionReason
  const findings = (Array.isArray(ai?.documents) ? ai.documents.flatMap((item) => Array.isArray(item.findings) ? item.findings : []) : [])
  const priorityFindings = (findings.length ? findings : Array.isArray(ai?.findings) ? ai.findings : [])
    .filter((item) => item.severity === 'HIGH' || item.severity === 'MEDIUM').slice(0, 3)
  return <div className="admin-document-detail-grid">
    <InfoCard title="Thông tin tài liệu" className="admin-document-card--wide">
      <dl className="admin-document-fields">
        <Field label="Tiêu đề" value={document.title} />
        <Field label="Mô tả" value={document.description} />
        <Field label="Môn học" value={document.subjectName} />
        <Field label="Mã môn học" value={document.subjectCode} />
        <Field label="Loại tài liệu" value={typeLabels[document.documentType] || document.documentType} />
        <Field label="Định dạng tệp" value={document.fileType} />
        <Field label="Dung lượng" value={fileSize(document.fileSize)} />
        <Field label="Ngày tải lên" value={dateTime(document.createdAt)} />
        <Field label="Cập nhật gần nhất" value={dateTime(document.updatedAt)} />
      </dl>
    </InfoCard>
    <InfoCard title="Người tải lên">
      <div className="admin-document-uploader"><span className="admin-document-uploader__avatar" aria-hidden="true">{(document.uploaderName || document.uploaderEmail || 'N').slice(0, 1).toUpperCase()}</span><div><strong>{document.uploaderName || 'Chưa cập nhật'}</strong><small>{document.uploaderEmail || '—'}</small></div></div>
      <dl className="admin-document-fields"><Field label="Khoa" value={document.facultyName} /><Field label="Ngành" value={document.majorName} /></dl>
    </InfoCard>
    <InfoCard title="Tệp đính kèm">
      <div className="admin-document-file"><span className="moderation-file-type-badge">{document.fileType || 'FILE'}</span><div><strong>{document.fileName || 'Tài liệu'}</strong><small>{fileSize(document.fileSize)}</small></div></div>
      {ai?.documents?.[0]?.pdfPages != null && <p className="admin-document-file-pages">{ai.documents[0].pdfPages} trang</p>}
      <div className="admin-document-card-actions"><button type="button" onClick={onPreview}>Xem trước</button><button type="button" onClick={onDownload} disabled={downloadBusy}>{downloadBusy ? 'Đang tải…' : 'Tải xuống'}</button></div>
    </InfoCard>
    <InfoCard title="Thông tin kiểm duyệt" className="admin-document-card--wide">
      <dl className="admin-document-fields">
        <Field label="Trạng thái" value={statusLabels[document.status] || document.status} />
        {document.status === 'HIDDEN' && <Field label="Hiển thị" value="Đã ẩn khỏi trang người dùng" />}
        {hiddenEvent && <Field label="Lý do ẩn" value={hiddenEvent.reason} />}
        {hiddenEvent && <Field label="Người ẩn" value={hiddenEvent.moderatorName} />}
        {hiddenEvent && <Field label="Thời gian ẩn" value={dateTime(hiddenEvent.createdAt)} />}
        <Field label="Phân tích AI" value={aiLoading ? 'Đang tải…' : aiError ? 'Không thể tải kết quả' : ({ COMPLETED: 'Hoàn tất', PARTIAL: 'Một phần', PENDING: 'Đang chờ', PROCESSING: 'Đang phân tích', FAILED: 'Thất bại' }[ai?.status] || 'Chưa có kết quả')} />
        <Field label="Mức rủi ro" value={aiLoading ? 'Đang tải…' : riskLabels[ai?.riskLevel] || 'Chưa xác định'} />
        {reviewedAt && <Field label="Người kiểm duyệt" value={reviewer || 'Quản trị viên'} />}
        {reviewedAt && <Field label="Thời gian kiểm duyệt" value={dateTime(reviewedAt)} />}
        {document.status === 'REJECTED' && <Field label="Lý do từ chối" value={rejectionReason} />}
      </dl>
      {ai?.summary && <p className="admin-document-ai-summary">{ai.summary}</p>}
      {document.status === 'PENDING' && priorityFindings.length > 0 && <div className="admin-document-ai-findings"><h3>Điểm AI cần xem</h3><ul>{priorityFindings.map((item, index) => <li key={`${item.category}-${index}`}><strong>{item.severity === 'HIGH' ? 'Rủi ro cao' : 'Cần xem'}</strong> · {item.description}</li>)}</ul></div>}
      {aiError && <p className="admin-error" role="alert">{aiError}</p>}
    </InfoCard>
    {document.everPublished && <InfoCard title="Thống kê tương tác">
      <dl className="admin-document-fields"><Field label="Lượt xem" value={document.viewCount ?? 0} /><Field label="Lượt tải xuống" value={document.downloadCount ?? 0} />{document.averageRating != null && <Field label="Đánh giá trung bình" value={Number(document.averageRating).toFixed(1)} />}{canSeeReports && <Field label="Báo cáo vi phạm" value={reportCount == null ? 'Đang tải…' : reportCount} />}</dl>
    </InfoCard>}
  </div>
}

function HistoryTab({ items }) {
  if (!items.length) return <div className="admin-document-empty">Chưa có hoạt động nào được ghi nhận.</div>
  return <ol className="admin-document-timeline">{items.map((item) =>
    <li key={item.id}><span className="admin-document-timeline__dot" aria-hidden="true" /><div><time dateTime={item.createdAt}>{dateTime(item.createdAt)}</time><strong>{activityLabels[item.action] || item.action}</strong><small>{item.moderatorName || 'Hệ thống'}</small>{item.reason && <p>{item.reason}</p>}</div></li>)}</ol>
}

function ReportsTab({ items }) {
  if (!items.length) return <div className="admin-document-empty">Tài liệu này chưa có báo cáo vi phạm.</div>
  return <div className="admin-document-reports">{items.map((item) => <article key={item.id}>
    <div><strong>{REPORT_REASON_LABELS[item.reason] || item.reason}</strong><span>{reportStatuses[item.status] || item.status}</span></div>
    <p>{item.description || 'Không có mô tả bổ sung.'}</p>
    <small>{item.reporterName || item.reporterEmail || 'Người dùng'} · {dateTime(item.createdAt)}</small>
  </article>)}<Link to="/admin/reports" className="admin-document-reports__link">Đi đến xử lý báo cáo →</Link></div>
}

export default function AdminDocumentDetailPage({ id, onBack, onReview, permissions = {} }) {
  const [document, setDocument] = useState(null)
  const [versions, setVersions] = useState(null)
  const [tab, setTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [ai, setAi] = useState(undefined)
  const [aiError, setAiError] = useState('')
  const [history, setHistory] = useState(null)
  const [historyError, setHistoryError] = useState('')
  const [historyRetry, setHistoryRetry] = useState(0)
  const [reports, setReports] = useState(null)
  const [reportsError, setReportsError] = useState('')
  const [reportsRetry, setReportsRetry] = useState(0)
  const [reportCount, setReportCount] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const previewUrlRef = useRef('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [previewRetry, setPreviewRetry] = useState(0)
  const [downloadBusy, setDownloadBusy] = useState(false)
  const [visibilityAction, setVisibilityAction] = useState('')
  const [visibilityReason, setVisibilityReason] = useState('')
  const [visibilityBusy, setVisibilityBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const canReview = permissions.canApprove || permissions.canReject
  const canSeeReports = permissions.canSeeReports

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([getModerationDocument(id), getAdminDocumentVersions(id)])
      .then(([detail, versionResult]) => { if (active) { setDocument(detail.result); setVersions(versionResult.result || []); setLoading(false) } })
      .catch((failure) => { if (active) { setError(failure.message || 'Không thể tải chi tiết tài liệu.'); setLoading(false) } })
    return () => { active = false }
  }, [id, retry])

  useEffect(() => {
    let active = true
    setAi(undefined)
    setAiError('')
    getDocumentAiModeration(id)
      .then((response) => { if (active) setAi(response.result || null) })
      .catch((failure) => { if (active) { setAi(null); setAiError(failure.message || 'Không thể tải kết quả AI.') } })
    return () => { active = false }
  }, [id, retry])

  useEffect(() => {
    if (!document?.everPublished || !canSeeReports) return undefined
    let active = true
    getAdminDocumentReportCount(id)
      .then((response) => { if (active) setReportCount(response.result ?? 0) })
      .catch(() => { if (active) setReportCount('—') })
    return () => { active = false }
  }, [id, document?.everPublished, canSeeReports, retry])

  useEffect(() => {
    if ((tab !== 'history' && document?.status !== 'HIDDEN') || history !== null) return undefined
    let active = true
    setHistoryError('')
    getAdminDocumentHistory(id)
      .then((response) => { if (active) setHistory(response.result || []) })
      .catch((failure) => { if (active) setHistoryError(failure.message || 'Không thể tải lịch sử.') })
    return () => { active = false }
  }, [tab, history, id, historyRetry, document?.status])

  useEffect(() => {
    if (tab !== 'reports' || reports !== null || !canSeeReports) return undefined
    let active = true
    setReportsError('')
    getAdminDocumentReports(id)
      .then((response) => { if (active) setReports(response.result || []) })
      .catch((failure) => { if (active) setReportsError(failure.message || 'Không thể tải báo cáo.') })
    return () => { active = false }
  }, [tab, reports, id, canSeeReports, reportsRetry])

  useEffect(() => {
    if (tab !== 'content' || !document || previewUrl) return undefined
    if (!(document.fileType === 'PDF' || document.previewStatus === 'AVAILABLE')) return undefined
    let active = true
    setPreviewLoading(true)
    setPreviewError('')
    getModerationDocumentPreview(id)
      .then((blob) => {
        if (!blob.size) throw new Error('Bản xem trước chưa sẵn sàng.')
        const url = URL.createObjectURL(blob)
        if (active) { previewUrlRef.current = url; setPreviewUrl(url) } else URL.revokeObjectURL(url)
      })
      .catch((failure) => { if (active) setPreviewError(failure.message || 'Không thể mở bản xem trước.') })
      .finally(() => { if (active) setPreviewLoading(false) })
    return () => { active = false }
  }, [tab, document, previewUrl, id, previewRetry])

  useEffect(() => () => { if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current) }, [id])

  const download = async () => {
    setDownloadBusy(true)
    setActionError('')
    try {
      const blob = await getModerationDocumentContent(id)
      const url = URL.createObjectURL(blob)
      const link = window.document.createElement('a')
      link.href = url
      link.download = document.fileName || 'tai-lieu'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (failure) { setActionError(failure.message || 'Không thể tải tệp.') }
    finally { setDownloadBusy(false) }
  }

  const changeVisibility = async (event) => {
    event.preventDefault()
    if (!visibilityReason.trim()) return
    setVisibilityBusy(true)
    setActionError('')
    try {
      await moderateDocument(id, visibilityAction, visibilityReason.trim())
      setVisibilityAction('')
      setVisibilityReason('')
      setHistory(null)
      setReports(null)
      setRetry((value) => value + 1)
    } catch (failure) { setActionError(failure.message || 'Không thể thay đổi trạng thái hiển thị.') }
    finally { setVisibilityBusy(false) }
  }

  if (loading) return <DetailSkeleton />
  if (error || !document) return <div className="admin-document-detail"><p role="alert" className="admin-error">{error || 'Không tìm thấy tài liệu.'}</p><button type="button" onClick={() => setRetry((value) => value + 1)}>Thử lại</button><button type="button" onClick={onBack}>Quay lại danh sách</button></div>

  const version = versions?.[0]
  const showReview = document.status === 'PENDING' && canReview
  const showReports = Boolean(document.everPublished && canSeeReports)
  const tabs = [['overview', 'Tổng quan'], ['content', 'Nội dung'], ['ai', 'Kiểm duyệt AI'], ['history', 'Lịch sử'], ...(showReports ? [['reports', 'Báo cáo vi phạm']] : [])]
  const fileLabel = document.fileType || 'FILE'

  return <div className="admin-document-detail">
    <header className="admin-document-detail__header">
      <button type="button" className="admin-document-detail__back" onClick={onBack}>← Quay lại danh sách</button>
      <div className="admin-document-detail__headline"><span className="moderation-file-type-badge" aria-hidden="true">{fileLabel}</span><div><h1>{document.title}</h1><p>{fileLabel} · {document.subjectCode || 'Chưa có mã môn'} · {typeLabels[document.documentType] || document.documentType || 'Tài liệu'}</p></div><span className={`moderation-pill status-${String(document.status).toLowerCase()}`}>{statusLabels[document.status] || document.status}</span></div>
      <div className="admin-document-detail__actions">
        {showReview && <button type="button" className="admin-primary" onClick={() => onReview(id)}>Kiểm duyệt</button>}
        {(document.status === 'APPROVED' || (document.status === 'HIDDEN' && permissions.canHide && document.everPublished)) && <details className="admin-document-menu"><summary aria-label="Thao tác quản lý" title="Thao tác quản lý">⋯</summary><div>{document.status === 'APPROVED' && <Link to={`/documents/${id}`} target="_blank" rel="noreferrer">Xem trên trang người dùng</Link>}{permissions.canHide && (document.status === 'APPROVED' ? <button type="button" onClick={() => setVisibilityAction('HIDDEN')}>Ẩn tài liệu</button> : <button type="button" onClick={() => setVisibilityAction('RESTORED')}>Khôi phục hiển thị</button>)}</div></details>}
      </div>
    </header>
    <nav className="admin-document-detail__tabs" role="tablist" aria-label="Chi tiết tài liệu">{tabs.map(([key, label]) => <button key={key} id={`admin-document-tab-${key}`} type="button" role="tab" aria-selected={tab === key} aria-controls="admin-document-tab-panel" className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>{label}</button>)}</nav>
    {actionError && !visibilityAction && <p role="alert" className="admin-error">{actionError}</p>}
    <div className="admin-document-detail__body" role="tabpanel" id="admin-document-tab-panel" aria-labelledby={`admin-document-tab-${tab}`}>
      {tab === 'overview' && <Overview document={document} version={version} ai={ai} aiLoading={ai === undefined} aiError={aiError} reportCount={reportCount} canSeeReports={canSeeReports} hiddenEvent={document.status === 'HIDDEN' ? history?.find((item) => item.action === 'HIDDEN') : null} onPreview={() => setTab('content')} onDownload={download} downloadBusy={downloadBusy} />}
      {tab === 'content' && <section className="admin-document-content" aria-label="Nội dung tài liệu"><div className="admin-document-content__toolbar"><strong>{document.fileName}</strong><button type="button" onClick={download} disabled={downloadBusy}>{downloadBusy ? 'Đang tải…' : 'Tải xuống'}</button></div>{previewUrl ? <iframe title={`Xem trước ${document.title}`} src={previewUrl} /> : previewLoading ? <div className="admin-document-detail-skeleton admin-document-detail-skeleton--viewer" role="status" aria-label="Đang tải nội dung tài liệu" /> : previewError ? <div className="admin-document-empty" role="alert">{previewError}<button type="button" onClick={() => setPreviewRetry((value) => value + 1)}>Thử lại</button></div> : <div className="admin-document-empty">{document.previewStatus === 'PENDING' || document.previewStatus === 'CONVERTING' ? 'Bản xem trước đang được tạo.' : 'Chưa có bản xem trước cho định dạng này. Bạn có thể tải tệp gốc.'}</div>}</section>}
      {tab === 'ai' && <div className="admin-document-ai-tab">{ai === undefined ? <TabSkeleton kind="ai" /> : aiError ? <p className="admin-error" role="alert">{aiError}</p> : <AiModerationPanel kind="document" targetId={id} reportData={ai} />}</div>}
      {tab === 'history' && (historyError ? <div className="admin-document-empty" role="alert">{historyError}<button type="button" onClick={() => setHistoryRetry((value) => value + 1)}>Thử lại</button></div> : history === null ? <TabSkeleton kind="history" /> : <HistoryTab items={history} />)}
      {tab === 'reports' && showReports && (reportsError ? <div className="admin-document-empty" role="alert">{reportsError}<button type="button" onClick={() => setReportsRetry((value) => value + 1)}>Thử lại</button></div> : reports === null ? <TabSkeleton kind="reports" /> : <ReportsTab items={reports} />)}
    </div>
    {visibilityAction && <Modal title={visibilityAction === 'HIDDEN' ? 'Ẩn tài liệu' : 'Khôi phục hiển thị'} onClose={() => { setVisibilityAction(''); setVisibilityReason(''); setActionError('') }} busy={visibilityBusy}><form className="admin-document-hide-form" onSubmit={changeVisibility}><p>{visibilityAction === 'HIDDEN' ? 'Tài liệu sẽ không còn hiển thị công khai.' : 'Tài liệu sẽ hiển thị lại trên trang người dùng.'} Lý do được lưu vào lịch sử kiểm duyệt.</p><label htmlFor="admin-document-visibility-reason">{visibilityAction === 'HIDDEN' ? 'Lý do ẩn' : 'Lý do khôi phục'}</label><textarea id="admin-document-visibility-reason" value={visibilityReason} maxLength={1000} onChange={(event) => setVisibilityReason(event.target.value)} />{actionError && <p className="admin-error" role="alert">{actionError}</p>}<div><button type="button" onClick={() => { setVisibilityAction(''); setVisibilityReason(''); setActionError('') }} disabled={visibilityBusy}>Hủy</button><button type="submit" className="admin-primary" disabled={visibilityBusy || !visibilityReason.trim()}>{visibilityBusy ? 'Đang xử lý…' : visibilityAction === 'HIDDEN' ? 'Xác nhận ẩn' : 'Xác nhận khôi phục'}</button></div></form></Modal>}
  </div>
}
