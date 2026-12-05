import { useEffect, useState } from 'react'
import AiModerationPanel from '../components/AiModerationPanel'
import { AdminIcon, LoadingOverlay, Modal, Pagination, formatAdminNumber } from '../components/AdminUi'
import { getModerationDocument, getModerationDocumentPreview, getModerationPost, getModerationPostStats, getModerationPosts, moderateDocument, moderatePost } from '../services/adminApi'

const labels = {
  APPROVED: 'Đã duyệt', REJECTED: 'Bị từ chối', DRAFT: 'Bản nháp',
  UNPUBLISHED: 'Chưa công khai', PUBLISHED: 'Đã công khai', HIDDEN: 'Đã ẩn',
  ARCHIVED: 'Đã lưu trữ', PENDING: 'Chờ duyệt',
}
const visibilityLabels = { PUBLIC: 'Công khai', FOLLOWERS: 'Người theo dõi', PRIVATE: 'Riêng tư' }
const documentStatusLabels = { PENDING: 'Chờ duyệt', UNPUBLISHED: 'Chờ duyệt', APPROVED: 'Đã duyệt', PUBLISHED: 'Đã duyệt', REJECTED: 'Bị từ chối', HIDDEN: 'Đã ẩn' }
const scanStatusLabels = { CLEAN: 'An toàn', PENDING: 'Đang quét', SCANNING: 'Đang quét', INFECTED: 'Phát hiện rủi ro', FAILED: 'Quét lỗi' }
const POST_REFRESH_INTERVAL_MS = 5000

const formatDate = (value) => value ? new Date(value).toLocaleString('vi-VN') : '—'
const getInitials = (value = '') => value.trim().split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join('').toUpperCase() || 'U'
const getDisplayStatus = (post) => {
  if (post?.status === 'HIDDEN') return { key: 'hidden', label: labels.HIDDEN }
  if (post?.versionStatus === 'REJECTED') return { key: 'rejected', label: labels.REJECTED }
  if (post?.versionStatus === 'PENDING') return { key: 'pending', label: labels.PENDING }
  if (post?.status === 'PUBLISHED') return { key: 'published', label: labels.PUBLISHED }
  if (post?.versionStatus === 'DRAFT') return { key: 'draft', label: labels.DRAFT }
  return { key: String(post?.status || 'unpublished').toLowerCase(), label: labels[post?.status] || labels.UNPUBLISHED }
}

export default function AdminPostsPage({ mode = 'management' }) {
  const isModeration = mode === 'moderation'
  const [items, setItems] = useState([])
  const [stats, setStats] = useState(null)
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(isModeration ? 'PENDING' : '')
  const [periodFilter, setPeriodFilter] = useState('')
  const [selected, setSelected] = useState([])
  const [detail, setDetail] = useState(null)
  const [moderationRequest, setModerationRequest] = useState(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [reload, setReload] = useState(0)
  const [documentPreviews, setDocumentPreviews] = useState({})
  const [documentReviews, setDocumentReviews] = useState({})
  const [reviewTab, setReviewTab] = useState('content')

  useEffect(() => {
    let active = true
    let requestInFlight = false
    let intervalId
    const loadPosts = ({ background = false } = {}) => {
      if (requestInFlight) return
      requestInFlight = true
      if (!background) setLoading(true)
      Promise.all([
        getModerationPosts({
          page, size: 10, search: query.trim(),
          status: isModeration ? 'PENDING' : statusFilter,
          createdFrom: periodFilter === 'month'
            ? new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString('en-CA') : '',
        }),
        getModerationPostStats(),
      ]).then(([listResponse, statsResponse]) => {
        if (!active) return
        setItems(listResponse.result?.items || [])
        setTotal(listResponse.result?.totalElements || 0)
        setStats(statsResponse.result || null)
        setError('')
      }).catch((requestError) => active && setError(requestError.message || 'Không thể tải danh sách bài viết.'))
        .finally(() => {
          requestInFlight = false
          if (active && !background) setLoading(false)
        })
    }
    const timer = window.setTimeout(() => {
      loadPosts()
      if (isModeration) intervalId = window.setInterval(() => loadPosts({ background: true }), POST_REFRESH_INTERVAL_MS)
    }, query ? 250 : 0)
    return () => {
      active = false
      window.clearTimeout(timer)
      if (intervalId) window.clearInterval(intervalId)
    }
  }, [isModeration, page, periodFilter, query, reload, statusFilter])

  useEffect(() => {
    let active = true
    const objectUrls = []
    setDocumentPreviews({})
    if (!detail?.documents?.length) return () => { active = false }
    detail.documents.forEach(async (attachment) => {
      const status = attachment.previewStatus
      if (status === 'PENDING' || status === 'CONVERTING') {
        if (active) setDocumentPreviews((current) => ({ ...current, [attachment.id]: { status: 'pending' } }))
        return
      }
      if (status === 'FAILED') {
        if (active) setDocumentPreviews((current) => ({ ...current, [attachment.id]: { status: 'error', error: attachment.previewError } }))
        return
      }
      try {
        const blob = await getModerationDocumentPreview(attachment.id)
        if (!blob.size) throw new Error('Bản xem trước trống.')
        const url = URL.createObjectURL(blob)
        objectUrls.push(url)
        if (active) setDocumentPreviews((current) => ({ ...current, [attachment.id]: { status: 'ready', url } }))
      } catch (previewError) {
        if (active) setDocumentPreviews((current) => ({ ...current, [attachment.id]: { status: 'error', error: previewError.message } }))
      }
    })
    return () => {
      active = false
      objectUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [detail])

  useEffect(() => {
    let active = true
    setReviewTab('content')
    setDocumentReviews({})
    if (!detail?.documents?.length) return () => { active = false }
    Promise.all(detail.documents.map(async (attachment) => {
      try {
        const response = await getModerationDocument(attachment.id)
        return [attachment.id, response.result || attachment]
      } catch {
        return [attachment.id, attachment]
      }
    })).then((entries) => {
      if (active) setDocumentReviews(Object.fromEntries(entries))
    })
    return () => { active = false }
  }, [detail?.id])

  const selectable = items.filter((item) => item.versionStatus === 'PENDING')
  const allSelected = selectable.length > 0 && selectable.every((item) => selected.includes(item.id))
  const formatStat = (value) => value == null ? '—' : Number(value).toLocaleString('vi-VN')
  const toggleSelected = (id) => setSelected((current) => current.includes(id)
    ? current.filter((item) => item !== id) : [...current, id])

  const openDetail = async (item) => {
    setBusy(isModeration ? 'Đang mở màn hình kiểm duyệt…' : 'Đang tải chi tiết bài viết…')
    try {
      setDetail((await getModerationPost(item.id)).result)
      setReviewTab('content')
      setError('')
    } catch (requestError) { setError(requestError.message) } finally { setBusy('') }
  }

  const updateDocumentStatus = async (ids, action, actionReason = '') => {
    if (!ids.length) return
    setBusy(action === 'APPROVED' ? 'Đang phê duyệt tài liệu…' : 'Đang từ chối tài liệu…')
    try {
      await Promise.all(ids.map((id) => moderateDocument(id, action, actionReason)))
      const refreshed = await Promise.all(ids.map(async (id) => [id, (await getModerationDocument(id)).result]))
      setDocumentReviews((current) => ({ ...current, ...Object.fromEntries(refreshed) }))
      setNotice(action === 'APPROVED' ? 'Đã duyệt tài liệu.' : 'Đã từ chối tài liệu.')
      setModerationRequest(null)
      setReason('')
      setReasonError('')
      setReload((value) => value + 1)
    } catch (requestError) { setError(requestError.message) } finally { setBusy('') }
  }

  const updateStatus = async (ids, action, actionReason = '') => {
    if (!ids.length) return
    setBusy(action === 'APPROVED' ? 'Đang phê duyệt bài viết…' : action === 'HIDDEN' ? 'Đang ẩn bài viết…' : 'Đang từ chối bài viết…')
    try {
      await Promise.all(ids.map((id) => moderatePost(id, action, actionReason)))
      setNotice(action === 'APPROVED' ? 'Đã duyệt bài viết đã chọn.' : action === 'HIDDEN' ? 'Đã ẩn bài viết.' : 'Đã từ chối bài viết đã chọn.')
      setSelected([])
      setDetail(null)
      setModerationRequest(null)
      setReason('')
      setReasonError('')
      setReload((value) => value + 1)
    } catch (requestError) { setError(requestError.message) } finally { setBusy('') }
  }

  const openReasonDialog = (ids, label, action = 'REJECTED', kind = 'post') => {
    if (!ids.length) return
    setReason('')
    setReasonError('')
    setModerationRequest({ ids, label, action, kind })
  }

  const submitReason = (event) => {
    event.preventDefault()
    const normalizedReason = reason.trim()
    if (!normalizedReason) {
      setReasonError(moderationRequest?.kind === 'document'
        ? 'Vui lòng nhập lý do từ chối tài liệu.'
        : moderationRequest?.action === 'HIDDEN' ? 'Vui lòng nhập lý do ẩn bài viết.' : 'Vui lòng nhập lý do từ chối bài viết.')
      return
    }
    if (moderationRequest?.kind === 'document') updateDocumentStatus(moderationRequest.ids, moderationRequest.action, normalizedReason)
    else updateStatus(moderationRequest.ids, moderationRequest.action, normalizedReason)
  }

  const detailStatus = detail ? getDisplayStatus(detail) : null

  const renderReviewTab = () => {
    if (reviewTab === 'images') {
      return detail.images?.length ? <div className="admin-post-tab-grid">{detail.images.map((image, index) => image.imageUrl && <figure key={image.id} className="admin-post-tab-image"><img src={image.imageUrl} alt={`Ảnh đính kèm ${index + 1}`} /><figcaption>Ảnh {index + 1}</figcaption></figure>)}</div> : <div className="admin-post-tab-empty">Bài viết không có hình ảnh.</div>
    }
    if (reviewTab === 'documents') {
      const documents = detail.documents || []
      return documents.length ? <div className="admin-post-document-review-wrap"><table className="admin-post-document-review"><thead><tr><th>Tài liệu</th><th>Định dạng</th><th>Quét tệp</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{documents.map((attachment) => {
        const document = documentReviews[attachment.id] || attachment
        const status = documentStatusLabels[document.status] || documentStatusLabels.PENDING
        const canApprove = ['PENDING', 'UNPUBLISHED'].includes(document.status) && document.scanStatus === 'CLEAN'
        const preview = documentPreviews[attachment.id]
        return <tr key={attachment.id}><td><div className="admin-post-document-cell"><span className="moderation-file-type-badge">{document.fileType || attachment.fileType || 'FILE'}</span><div><b>{document.title || attachment.title || attachment.fileName || 'Tài liệu đính kèm'}</b><small>{document.fileName || attachment.fileName || '—'}</small></div></div></td><td>{document.fileType || attachment.fileType || '—'}</td><td><span className={`admin-post-review-scan scan-${String(document.scanStatus || 'PENDING').toLowerCase()}`}>{scanStatusLabels[document.scanStatus] || 'Chưa rõ'}</span></td><td><span className={`moderation-pill status-${String(document.status || 'PENDING').toLowerCase()}`}>{status}</span></td><td><div className="admin-post-document-actions">{preview?.status === 'ready' ? <a href={preview.url} target="_blank" rel="noreferrer">Xem tệp</a> : <span className="admin-post-document-preview-state">{preview?.status === 'error' ? 'Không xem trước' : 'Đang tải'}</span>}{canApprove && isModeration && <><button className="is-reject" type="button" onClick={() => openReasonDialog([attachment.id], document.title || attachment.fileName || 'tài liệu', 'REJECTED', 'document')}>Từ chối</button><button className="is-approve" type="button" onClick={() => updateDocumentStatus([attachment.id], 'APPROVED')}>Duyệt</button></>}</div></td></tr>
      })}</tbody></table></div> : <div className="admin-post-tab-empty">Bài viết không có tài liệu đính kèm.</div>
    }
    return <article className="admin-post-content-panel"><p>{detail.content || 'Bài viết không có nội dung văn bản.'}</p></article>
  }

  return <div className="admin-moderation admin-post-moderation">
    {(busy || loading) && <LoadingOverlay message={busy || 'Đang tải danh sách bài viết…'} />}
    {!detail && <>
      <div className="admin-moderation-stats">
        <article><div><small>{isModeration ? 'Chờ phê duyệt' : 'Tổng bài viết'}</small><strong>{formatStat(isModeration ? stats?.pending : stats?.total)}</strong></div><span>▣</span></article>
        <article><div><small>{isModeration ? 'Đã duyệt hôm nay' : 'Đã công khai'}</small><strong className="is-blue">{formatStat(isModeration ? stats?.approvedToday : stats?.approved)}</strong></div><span>✓</span></article>
        <article><div><small>{isModeration ? 'Từ chối hôm nay' : 'Chờ duyệt'}</small><strong className={isModeration ? 'is-red' : ''}>{formatStat(isModeration ? stats?.rejectedToday : stats?.pending)}</strong></div><span>×</span></article>
        <article><div><small>{isModeration ? 'Tổng bài viết' : 'Bị từ chối'}</small><strong className={isModeration ? '' : 'is-red'}>{formatStat(isModeration ? stats?.total : stats?.rejected)}</strong></div><span>▤</span></article>
      </div>
      <section className="admin-moderation-panel">
        <div className="admin-moderation-toolbar">
          <div className="admin-moderation-filters">
            <label className="admin-moderation-search"><AdminIcon name="search" /><input aria-label="Tìm kiếm bài viết, người đăng" placeholder="Tìm nội dung hoặc người đăng…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} /></label>
            {!isModeration && <select aria-label="Lọc trạng thái bài viết" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0) }}>
              <option value="">Tất cả trạng thái</option><option value="PENDING">Chờ duyệt ({formatStat(stats?.pending)})</option><option value="PUBLISHED">Đã công khai</option><option value="REJECTED">Bị từ chối</option><option value="HIDDEN">Đã ẩn</option><option value="DRAFT">Bản nháp</option>
            </select>}
            <select aria-label="Lọc thời gian" value={periodFilter} onChange={(event) => { setPeriodFilter(event.target.value); setPage(0) }}><option value="">Mọi thời gian</option><option value="month">Tháng này</option></select>
          </div>
          {isModeration && <div className="admin-moderation-bulk-actions"><span className="admin-selected-count">{selected.length ? `Đã chọn ${selected.length}` : 'Chưa chọn bài viết'}</span><button type="button" onClick={() => openReasonDialog(selected, `${selected.length} bài viết đã chọn`)} disabled={!selected.length}>Từ chối</button><button className="admin-primary" type="button" onClick={() => updateStatus(selected, 'APPROVED')} disabled={!selected.length || Boolean(busy)}>Duyệt đã chọn</button></div>}
        </div>
        {notice && <p className="admin-success" role="status">{notice}</p>}
        {error && <p className="admin-error" role="alert">{error} <button type="button" onClick={() => setReload((value) => value + 1)}>Thử lại</button></p>}
        <div className="admin-moderation-table-scroll">
          <table className={`admin-moderation-table${isModeration ? '' : ' is-management'}`}>
            <thead><tr>{isModeration && <th><input aria-label="Chọn tất cả bài viết chờ duyệt" type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? [] : selectable.map((item) => item.id))} /></th>}<th>BÀI VIẾT</th><th>NGƯỜI ĐĂNG</th><th>ĐÍNH KÈM</th><th>PHẠM VI</th><th>TRẠNG THÁI</th><th>TƯƠNG TÁC</th><th>NGÀY TẠO</th><th>THAO TÁC</th></tr></thead>
            <tbody>{items.length ? items.map((item) => {
              const status = getDisplayStatus(item)
              return <tr key={item.id}>{isModeration && <td><input aria-label={`Chọn bài viết của ${item.authorName}`} type="checkbox" checked={selected.includes(item.id)} disabled={item.versionStatus !== 'PENDING'} onChange={() => toggleSelected(item.id)} /></td>}<td><div className="moderation-document"><span className="moderation-file-type-badge post">POST</span><b>{item.content?.trim() || 'Bài viết có tệp đính kèm'}</b></div></td><td><div className="moderation-uploader"><b>{item.authorName}</b><small>{item.authorEmail}</small></div></td><td>{item.imageCount || 0} ảnh · {item.documentCount || 0} tài liệu</td><td><span className="admin-badge">{visibilityLabels[item.visibility] || item.visibility}</span></td><td><span className={`moderation-pill status-${status.key}`}>{status.label}</span></td><td className="moderation-interactions">◉ {formatAdminNumber(item.viewCount)} &nbsp; ☆ {formatAdminNumber(item.reactionCount)} &nbsp; □ {formatAdminNumber(item.commentCount)}</td><td>{formatDate(item.reviewSubmittedAt || item.createdAt)}</td><td><button className="moderation-action" type="button" onClick={() => openDetail(item)}>{isModeration ? 'Kiểm duyệt' : 'Chi tiết'}</button></td></tr>
            }) : <tr><td colSpan={isModeration ? 9 : 8} className="admin-empty">{isModeration ? 'Không có bài viết đang chờ duyệt.' : 'Không tìm thấy bài viết phù hợp.'}</td></tr>}</tbody>
          </table>
        </div>
        <Pagination page={page} total={total} size={10} onChange={setPage} />
      </section>
    </>}

    {detail && <section className="admin-post-review-modern" aria-labelledby="post-review-title">
      <header className="admin-post-review-modern__header"><div className="admin-post-review-author"><span className="admin-post-avatar" aria-hidden="true">{getInitials(detail.authorName)}</span><div><b>{detail.authorName || 'Người dùng EduShare'}</b><small>{visibilityLabels[detail.visibility] || detail.visibility || 'Công khai'} · {formatDate(detail.reviewSubmittedAt || detail.createdAt)}</small></div></div><span className={`moderation-pill status-${detailStatus.key}`}>{detailStatus.label}</span></header>
      <nav className="admin-post-review-tabs" role="tablist" aria-label="Nội dung cần kiểm duyệt"><button className={reviewTab === 'content' ? 'is-active' : ''} aria-selected={reviewTab === 'content'} onClick={() => setReviewTab('content')} role="tab" type="button">Nội dung</button><button className={reviewTab === 'images' ? 'is-active' : ''} aria-selected={reviewTab === 'images'} onClick={() => setReviewTab('images')} role="tab" type="button">Hình ảnh <span>{detail.images?.length || 0}</span></button><button className={reviewTab === 'documents' ? 'is-active' : ''} aria-selected={reviewTab === 'documents'} onClick={() => setReviewTab('documents')} role="tab" type="button">Tài liệu <span>{detail.documents?.length || 0}</span></button></nav>
      <main className="admin-post-review-modern__body"><section className="admin-post-review-modern__panel">{renderReviewTab()}</section><div><AiModerationPanel kind="post" targetId={detail.id} canRetry={isModeration && detail.versionStatus === 'PENDING'} attachments={(detail.documents || []).map((item) => ({ documentVersionId: item.documentVersionId, title: item.title, previewUrl: documentPreviews[item.id]?.url }))} /><section className="admin-post-review-modern__decision" aria-label="Quyết định kiểm duyệt"><div><h2>Quyết định</h2><span>{isModeration ? 'Chọn hành động cho bài viết này.' : 'Quản lý trạng thái bài viết.'}</span></div>{isModeration ? <div className="admin-post-detail__actions"><button type="button" onClick={() => openReasonDialog([detail.id], 'bài viết này')}>Từ chối</button><button className="admin-primary" type="button" onClick={() => updateStatus([detail.id], 'APPROVED')}>Phê duyệt bài viết</button></div> : detail.status === 'PUBLISHED' ? <div className="admin-post-detail__actions"><button type="button" onClick={() => openReasonDialog([detail.id], 'bài viết này', 'HIDDEN')}>Ẩn bài viết</button></div> : <span className="admin-post-review-muted">Không có thao tác.</span>}</section></div></main>
    </section>}

    {false && detail && <section className="admin-post-review-screen" aria-labelledby="post-review-title">
      <header className="admin-post-review-screen__topbar"><button className="admin-post-back-button" type="button" onClick={() => setDetail(null)}>← <span>Quay lại danh sách</span></button><div><span className="admin-post-review-eyebrow">{isModeration ? 'KIỂM DUYỆT NỘI DUNG' : 'QUẢN LÝ NỘI DUNG'}</span><h1 id="post-review-title">Bài viết của {detail.authorName || 'người dùng EduShare'}</h1></div><span className={`moderation-pill status-${detailStatus.key}`}>{detailStatus.label}</span></header>
      <div className="admin-post-review-layout"><main className="admin-post-review-main"><article className="admin-post-facebook-card"><header className="admin-post-facebook-header"><span className="admin-post-avatar" aria-hidden="true">{getInitials(detail.authorName)}</span><div><b>{detail.authorName || 'Người dùng EduShare'}</b><small>{visibilityLabels[detail.visibility] || detail.visibility || 'Công khai'} · gửi {formatDate(detail.reviewSubmittedAt || detail.createdAt)}</small></div></header><div className="admin-post-facebook-copy">{detail.content || 'Bài viết không có nội dung văn bản.'}</div>{detail.images?.length > 0 && <section className="admin-post-review-section"><h2>Hình ảnh ({detail.images.length})</h2><div className="admin-post-image-grid">{detail.images.map((image) => image.imageUrl && <img key={image.id} src={image.imageUrl} alt="Ảnh đính kèm bài viết" />)}</div></section>}<footer className="admin-post-facebook-footer"><span>{detail.images?.length || 0} ảnh</span><span>{detail.documents?.length || 0} tài liệu</span><span>{detail.authorEmail}</span></footer></article></main>
        <aside className="admin-post-review-aside">
          <section className="admin-post-review-card"><header><div><span className="admin-post-review-eyebrow">TÀI LIỆU ĐÍNH KÈM</span><h2>Bản xem trước</h2></div><span className="admin-post-attachment-count">{detail.documents?.length || 0}</span></header>{detail.documents?.length > 0 ? <div className="admin-post-document-previews">{detail.documents.map((attachment) => { const preview = documentPreviews[attachment.id]; return <article className="admin-post-document-preview" key={attachment.id}><header><div><b>{attachment.title || attachment.fileName || 'Tài liệu đính kèm'}</b><small>{attachment.fileName || attachment.fileType || 'Tài liệu'}</small></div><span>{attachment.fileType || 'FILE'}</span></header>{preview?.status === 'ready' && <iframe title={`Bản xem trước ${attachment.title || attachment.fileName || attachment.id}`} src={preview.url} />}{preview?.status === 'pending' && <div className="admin-post-preview-placeholder">Đang tạo bản xem trước…</div>}{preview?.status === 'error' && <div className="admin-post-preview-placeholder">Chưa có bản xem trước tài liệu.</div>}{!preview && <div className="admin-post-preview-placeholder">Đang tải bản xem trước…</div>}</article> })}</div> : <p className="admin-post-review-empty">Bài viết này không có tài liệu đính kèm.</p>}</section>
          <section className="admin-post-review-card admin-post-review-decision"><span className="admin-post-review-eyebrow">{isModeration ? 'QUYẾT ĐỊNH KIỂM DUYỆT' : 'THAO TÁC QUẢN LÝ'}</span>{isModeration ? <><p>Kiểm tra nội dung, hình ảnh và tài liệu trước khi quyết định.</p><div className="admin-post-detail__actions"><button type="button" onClick={() => openReasonDialog([detail.id], 'bài viết này')}>Từ chối</button><button className="admin-primary" type="button" onClick={() => updateStatus([detail.id], 'APPROVED')}>Phê duyệt bài viết</button></div></> : detail.status === 'PUBLISHED' ? <><p>Bài viết đang công khai. Bạn có thể ẩn bài nếu nội dung không còn phù hợp.</p><div className="admin-post-detail__actions"><button type="button" onClick={() => openReasonDialog([detail.id], 'bài viết này', 'HIDDEN')}>Ẩn bài viết</button></div></> : <p>Không có thao tác quản lý bổ sung cho trạng thái hiện tại.</p>}</section>
          {detail.history?.length > 0 && <section className="admin-post-review-card admin-post-history-card"><header><div><span className="admin-post-review-eyebrow">LỊCH SỬ</span><h2>Kiểm duyệt bài viết</h2></div></header><div className="admin-post-history-list">{detail.history.map((item) => <div key={item.id}><b>{labels[item.action] || item.action}</b><small>{formatDate(item.createdAt)} · {item.moderatorName}</small>{item.reason && <p>{item.reason}</p>}</div>)}</div></section>}
        </aside>
      </div>
    </section>}

    {moderationRequest && <Modal title={moderationRequest.kind === 'document' ? 'Từ chối tài liệu' : moderationRequest.action === 'HIDDEN' ? 'Ẩn bài viết' : 'Từ chối bài viết'} onClose={() => setModerationRequest(null)} busy={Boolean(busy)}><form className="moderation-reject-form" onSubmit={submitReason}><p>Bạn đang {moderationRequest.action === 'HIDDEN' ? 'ẩn' : 'từ chối'} <strong>{moderationRequest.label}</strong>. Lý do sẽ được lưu vào lịch sử kiểm duyệt.</p><label htmlFor="post-moderation-reason">Lý do <span aria-hidden="true">*</span></label><textarea id="post-moderation-reason" autoFocus rows="5" maxLength="1000" value={reason} onChange={(event) => { setReason(event.target.value); if (reasonError) setReasonError('') }} aria-invalid={Boolean(reasonError)} /><div className="moderation-reject-meta"><small>{moderationRequest.kind === 'document' ? 'Nêu rõ vấn đề để người tải có thể điều chỉnh tài liệu.' : 'Nhập lý do cụ thể để người đăng hiểu quyết định.'}</small><small>{reason.length}/1000</small></div>{reasonError && <p className="moderation-reject-error" role="alert">{reasonError}</p>}<div className="admin-modal-actions"><button type="button" onClick={() => setModerationRequest(null)} disabled={Boolean(busy)}>Hủy</button><button className="moderation-confirm-reject" disabled={Boolean(busy) || !reason.trim()} type="submit">{moderationRequest.kind === 'document' ? 'Xác nhận từ chối' : moderationRequest.action === 'HIDDEN' ? 'Xác nhận ẩn' : 'Xác nhận từ chối'}</button></div></form></Modal>}
  </div>
}
