import { useEffect, useState } from 'react'
import { getDocumentAiModeration, getPostAiModeration, reanalyzeDocumentWithAi, reanalyzePostWithAi } from '../services/adminApi'

const statuses = {
  PENDING: 'Đang chờ phân tích', PROCESSING: 'Đang phân tích', COMPLETED: 'Hoàn tất',
  PARTIAL: 'Phân tích một phần', FAILED: 'Phân tích lỗi',
  UNSUPPORTED: 'Không hỗ trợ', SKIPPED: 'Chưa thể phân tích',
}
const risks = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao', UNKNOWN: 'Chưa xác định' }
const checks = {
  educationalRelevance: 'Phù hợp học tập', spam: 'Nội dung rác và quảng cáo',
  inappropriateContent: 'Nội dung không phù hợp', titleConsistency: 'Khớp tiêu đề',
  descriptionConsistency: 'Khớp mô tả', subjectConsistency: 'Khớp môn học',
  documentTypeConsistency: 'Khớp loại tài liệu', personalInformation: 'Thông tin cá nhân',
}
const checkLabels = { PASS: 'Đạt', WARNING: 'Cần xem', FAIL: 'Có vấn đề', UNKNOWN: 'Chưa rõ', NOT_APPLICABLE: 'Không áp dụng' }
const severities = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao' }
const findingCategories = {
  SPAM: 'Nội dung rác hoặc quảng cáo',
  SUBJECT_MISMATCH: 'Môn học không khớp',
  SUBJECT_INCONSISTENCY: 'Môn học chưa phù hợp',
  TITLE_MISMATCH: 'Tiêu đề không khớp',
  TITLE_INCONSISTENCY: 'Tiêu đề chưa phù hợp',
  DESCRIPTION_MISMATCH: 'Mô tả không khớp',
  DESCRIPTION_INCONSISTENCY: 'Mô tả chưa phù hợp',
  DOCUMENT_TYPE_MISMATCH: 'Loại tài liệu không khớp',
  EDUCATIONAL_RELEVANCE: 'Mức độ phù hợp học tập',
  INAPPROPRIATE_CONTENT: 'Nội dung không phù hợp',
  PERSONAL_INFORMATION: 'Thông tin cá nhân',
  COPYRIGHT: 'Vấn đề bản quyền',
}

function findingCategoryLabel(category) {
  const code = String(category || '').trim().toUpperCase().replace(/[\s-]+/g, '_')
  return findingCategories[code] || (/[^\x00-\x7F]/.test(String(category)) ? category : 'Vấn đề cần xem')
}

function Findings({ items = [], previewUrl }) {
  if (!items.length) return <p>Không có vấn đề cụ thể được AI báo cáo.</p>
  return <ul className="ai-moderation-findings">{items.map((item, index) => <li key={`${item.category}-${index}`}>
    <strong>{findingCategoryLabel(item.category)} · {severities[item.severity] || 'Chưa rõ mức độ'}</strong>
    {item.pageNumber && <span> · Trang {item.pageNumber}</span>}
    <p>{item.description}</p>
    {item.evidence && <small>{item.evidence}</small>}
    {item.pageNumber && previewUrl && <a href={`${previewUrl}#page=${item.pageNumber}`} target="_blank" rel="noreferrer">Mở trang gợi ý</a>}
  </li>)}</ul>
}

function CheckList({ entries }) {
  return <dl className="ai-moderation-checks">{entries.map(([key, value]) =>
    <div key={key}><dt>{checks[key] || 'Tiêu chí khác'}</dt><dd className={`ai-check-${value.toLowerCase()}`}>{checkLabels[value] || 'Chưa rõ'}</dd></div>
  )}</dl>
}

export default function AiModerationPanel({ kind, targetId, canRetry = false, previewUrl = '', attachments = [], reportData = undefined }) {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (reportData !== undefined) return undefined
    if (!targetId) return undefined
    let active = true
    const fetchReport = () => (kind === 'post' ? getPostAiModeration(targetId) : getDocumentAiModeration(targetId))
      .then((response) => { if (active) { setReport(response.result || null); setError(''); setLoading(false) } })
      .catch((failure) => { if (active) { setError(failure.message || 'Không tải được báo cáo AI.'); setLoading(false) } })
    setReport(null)
    setLoading(true)
    fetchReport()
    const interval = window.setInterval(fetchReport, 5000)
    return () => { active = false; window.clearInterval(interval) }
  }, [kind, targetId, reportData])

  const retry = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await (kind === 'post' ? reanalyzePostWithAi(targetId) : reanalyzeDocumentWithAi(targetId))
      setReport(response.result || null)
    } catch (failure) {
      setError(failure.message || 'Không thể yêu cầu phân tích lại.')
    } finally {
      setBusy(false)
    }
  }

  const displayedReport = reportData === undefined ? report : reportData
  const displayedLoading = reportData === undefined && loading
  const checkEntries = Object.entries(displayedReport?.checks || {})
  const priorityChecks = checkEntries.filter(([, value]) => value === 'FAIL' || value === 'WARNING')
  const documentFindings = displayedReport?.documents?.flatMap((document) => document.findings || []) || []
  const priorityFindings = documentFindings.length ? documentFindings : (displayedReport?.findings || [])

  return <section className="ai-moderation-panel" aria-label="Trợ lý kiểm duyệt AI">
    <header><div><h3>Trợ lý kiểm duyệt AI</h3><small>Gợi ý để quản trị viên xem xét; quyết định cuối cùng thuộc về quản trị viên.</small></div>
      {canRetry && <button type="button" onClick={retry} disabled={busy}>{busy ? 'Đang gửi…' : 'Phân tích lại'}</button>}</header>
    {error && <p role="alert" className="ai-moderation-error">{error}</p>}
    {displayedLoading ? <p>Đang tải báo cáo…</p> : !displayedReport ? <p>Chưa có báo cáo cho nội dung hiện tại. Có thể AI đang tắt hoặc tài liệu đang chờ quét.</p> : <>
      <div className="ai-moderation-meta"><span>Trạng thái: <b>{statuses[displayedReport.status] || 'Chưa rõ'}</b></span>
        <span>Rủi ro: <b className={`ai-risk-${String(displayedReport.riskLevel).toLowerCase()}`}>{risks[displayedReport.riskLevel] || 'Chưa xác định'}</b></span>
        <span>Mô hình phân tích: {displayedReport.modelUsed || displayedReport.model || 'Chưa rõ'}</span>
        {kind === 'document' && (displayedReport.updatedAt || displayedReport.createdAt) && <span>Thời gian: {new Date(displayedReport.updatedAt || displayedReport.createdAt).toLocaleString('vi-VN')}</span>}
        {displayedReport.processingMillis != null && <span>{(displayedReport.processingMillis / 1000).toFixed(1)} giây</span>}</div>
      {kind === 'document' && (displayedReport.riskLevel === 'HIGH' || priorityChecks.length > 0 || priorityFindings.length > 0) &&
        <section className="ai-moderation-priority" aria-label="Điểm cần xem">
          <h4>{displayedReport.riskLevel === 'HIGH' ? 'Rủi ro cao · cần xem kỹ' : 'Điểm cần xem'}</h4>
          {priorityChecks.length > 0 && <CheckList entries={priorityChecks} />}
          {priorityFindings.length > 0 && <Findings items={priorityFindings} previewUrl={previewUrl} />}
          {priorityChecks.length === 0 && priorityFindings.length === 0 &&
            <p>Hãy đối chiếu tóm tắt và nội dung tài liệu trước khi quyết định.</p>}
        </section>}
      {displayedReport.summary && <div><h4>Tóm tắt</h4><p className="ai-moderation-summary">{displayedReport.summary}</p></div>}
      {checkEntries.length > 0 && (kind === 'document'
        ? <details className="ai-moderation-details"><summary>Toàn bộ {checkEntries.length} tiêu chí</summary><CheckList entries={checkEntries} /></details>
        : <div><h4>Tiêu chí</h4><CheckList entries={checkEntries} /></div>)}
      {kind !== 'document' && displayedReport.findings?.length > 0 && !displayedReport.documents?.some((document) => document.findings?.length > 0) &&
        <div><h4>Vấn đề được gợi ý</h4><Findings items={displayedReport.findings} previewUrl={previewUrl} /></div>}
      {displayedReport.documents?.length > 0 && (kind === 'document'
        ? <details className="ai-moderation-details"><summary>Phạm vi tài liệu ({displayedReport.documents.length})</summary>{displayedReport.documents.map((document) => {
          const attachment = attachments.find((item) => item.documentVersionId === document.documentVersionId)
          return <div className="ai-moderation-document" key={document.documentVersionId}>
            <b>{attachment?.title || 'Tài liệu'} · {statuses[document.status] || 'Chưa rõ'}</b>
            <small>{document.sentToProvider ? `Đã gửi toàn bộ PDF${document.pdfPages ? ` (${document.pdfPages} trang)` : ''}` : 'Chưa gửi PDF đến AI'}</small>
            {document.modelUsed && document.modelUsed !== (displayedReport.modelUsed || displayedReport.model) &&
              <small>Mô hình phân tích: {document.modelUsed}</small>}
            {document.summary && document.summary !== displayedReport.summary && <p className="ai-moderation-summary">{document.summary}</p>}
            {document.limitations && <p className="ai-moderation-limit">{document.limitations}</p>}
          </div>
        })}</details>
        : <div><h4>Phạm vi tài liệu</h4>{displayedReport.documents.map((document) => {
        const attachment = attachments.find((item) => item.documentVersionId === document.documentVersionId)
        const url = attachment?.previewUrl || previewUrl
        return <div className="ai-moderation-document" key={document.documentVersionId}>
          <b>{attachment?.title || 'Tài liệu'} · {statuses[document.status] || 'Chưa rõ'}</b>
          <small>{document.sentToProvider ? `Đã gửi toàn bộ PDF${document.pdfPages ? ` (${document.pdfPages} trang)` : ''}` : 'Chưa gửi PDF đến AI'}</small>
          {document.modelUsed && <small>Mô hình phân tích: {document.modelUsed}</small>}
          {document.summary && <p className="ai-moderation-summary">{document.summary}</p>}
          {document.limitations && <p className="ai-moderation-limit">{document.limitations}</p>}
          <Findings items={document.findings || []} previewUrl={url} />
        </div>
      })}</div>)}
      {displayedReport.limitations && <p className="ai-moderation-limit"><b>Giới hạn:</b> {displayedReport.limitations}</p>}
      {displayedReport.errorMessage && <p className="ai-moderation-limit">{displayedReport.errorMessage}</p>}
      {displayedReport.recommendation && <div><h4>Khuyến nghị</h4><p>{displayedReport.recommendation}</p></div>}
    </>}
  </section>
}
