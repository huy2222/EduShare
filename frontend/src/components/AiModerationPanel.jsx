import { useEffect, useState } from 'react'
import { getDocumentAiModeration, getPostAiModeration, reanalyzeDocumentWithAi, reanalyzePostWithAi } from '../services/adminApi'

const statuses = {
  PENDING: 'Đang chờ phân tích', PROCESSING: 'Đang phân tích', COMPLETED: 'Hoàn tất',
  PARTIAL: 'Phân tích một phần', FAILED: 'Phân tích lỗi',
  UNSUPPORTED: 'Không hỗ trợ', SKIPPED: 'Chưa thể phân tích',
}
const risks = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao', UNKNOWN: 'Chưa xác định' }
const checks = {
  educationalRelevance: 'Phù hợp học tập', spam: 'Spam và quảng cáo',
  inappropriateContent: 'Nội dung không phù hợp', titleConsistency: 'Khớp tiêu đề',
  descriptionConsistency: 'Khớp mô tả', subjectConsistency: 'Khớp môn học',
  documentTypeConsistency: 'Khớp loại tài liệu', personalInformation: 'Thông tin cá nhân',
}
const checkLabels = { PASS: 'Đạt', WARNING: 'Cần xem', FAIL: 'Có vấn đề', UNKNOWN: 'Chưa rõ', NOT_APPLICABLE: 'Không áp dụng' }

function Findings({ items = [], previewUrl }) {
  if (!items.length) return <p>Không có vấn đề cụ thể được AI báo cáo.</p>
  return <ul className="ai-moderation-findings">{items.map((item, index) => <li key={`${item.category}-${index}`}>
    <strong>{item.category} · {item.severity}</strong>
    {item.pageNumber && <span> · Trang {item.pageNumber}</span>}
    <p>{item.description}</p>
    {item.evidence && <small>{item.evidence}</small>}
    {item.pageNumber && previewUrl && <a href={`${previewUrl}#page=${item.pageNumber}`} target="_blank" rel="noreferrer">Mở trang gợi ý</a>}
  </li>)}</ul>
}

export default function AiModerationPanel({ kind, targetId, canRetry = false, previewUrl = '', attachments = [] }) {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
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
  }, [kind, targetId])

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

  return <section className="ai-moderation-panel" aria-label="Trợ lý kiểm duyệt AI">
    <header><div><h3>Trợ lý kiểm duyệt AI</h3><small>Gợi ý để admin xem xét; quyết định cuối cùng thuộc về admin.</small></div>
      {canRetry && <button type="button" onClick={retry} disabled={busy}>{busy ? 'Đang gửi…' : 'Phân tích lại'}</button>}</header>
    {error && <p role="alert" className="ai-moderation-error">{error}</p>}
    {loading ? <p>Đang tải báo cáo…</p> : !report ? <p>Chưa có báo cáo cho nội dung hiện tại. Có thể AI đang tắt hoặc tài liệu đang chờ quét.</p> : <>
      <div className="ai-moderation-meta"><span>Trạng thái: <b>{statuses[report.status] || report.status}</b></span>
        <span>Rủi ro: <b className={`ai-risk-${String(report.riskLevel).toLowerCase()}`}>{risks[report.riskLevel] || report.riskLevel}</b></span>
        <span>{report.provider} · {report.modelUsed || report.model}</span>
        {report.processingMillis != null && <span>{(report.processingMillis / 1000).toFixed(1)} giây</span>}</div>
      {report.summary && <div><h4>Tóm tắt</h4><p>{report.summary}</p></div>}
      {report.checks && Object.keys(report.checks).length > 0 && <div><h4>Tiêu chí</h4><dl className="ai-moderation-checks">{Object.entries(report.checks).map(([key, value]) => <div key={key}><dt>{checks[key] || key}</dt><dd className={`ai-check-${value.toLowerCase()}`}>{checkLabels[value] || value}</dd></div>)}</dl></div>}
      {report.findings?.length > 0 && !report.documents?.some((document) => document.findings?.length > 0) &&
        <div><h4>Vấn đề được gợi ý</h4><Findings items={report.findings} previewUrl={previewUrl} /></div>}
      {report.documents?.length > 0 && <div><h4>Phạm vi tài liệu</h4>{report.documents.map((document) => {
        const attachment = attachments.find((item) => item.documentVersionId === document.documentVersionId)
        const url = attachment?.previewUrl || previewUrl
        return <div className="ai-moderation-document" key={document.documentVersionId}>
          <b>{attachment?.title || 'Tài liệu'} · {statuses[document.status] || document.status}</b>
          <small>{document.sentToProvider ? `Đã gửi toàn bộ PDF${document.pdfPages ? ` (${document.pdfPages} trang)` : ''}` : 'Chưa gửi PDF đến AI'}</small>
          {document.modelUsed && <small>Model phân tích: {document.modelUsed}</small>}
          {document.summary && <p>{document.summary}</p>}
          {document.limitations && <p className="ai-moderation-limit">{document.limitations}</p>}
          <Findings items={document.findings || []} previewUrl={url} />
        </div>
      })}</div>}
      {report.limitations && <p className="ai-moderation-limit"><b>Giới hạn:</b> {report.limitations}</p>}
      {report.errorMessage && <p className="ai-moderation-limit">{report.errorMessage}</p>}
      {report.recommendation && <div><h4>Khuyến nghị</h4><p>{report.recommendation}</p></div>}
    </>}
  </section>
}
