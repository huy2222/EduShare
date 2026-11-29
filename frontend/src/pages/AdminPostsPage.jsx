import { useEffect, useState } from 'react'
import { AdminIcon, LoadingOverlay, Modal, Pagination, formatAdminNumber } from '../components/AdminUi'
import { getModerationDocumentPreview, getModerationPost, getModerationPostStats, getModerationPosts, moderatePost } from '../services/adminApi'

const labels = { APPROVED: 'Đã duyệt', REJECTED: 'Bị từ chối', UNPUBLISHED: 'Chưa công khai', PUBLISHED: 'Đã công khai', PENDING: 'Chờ duyệt' }
const visibilityLabels = { PUBLIC: 'Công khai', FOLLOWERS: 'Người theo dõi', PRIVATE: 'Riêng tư' }

const formatDate = (value) => value ? new Date(value).toLocaleString('vi-VN') : '—'
const getInitials = (value = '') => value.trim().split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join('').toUpperCase() || 'U'

export default function AdminPostsPage() {
  const [items, setItems] = useState([])
  const [stats, setStats] = useState(null)
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [reload, setReload] = useState(0)
  const [documentPreviews, setDocumentPreviews] = useState({})

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      setBusy('Đang tải hàng chờ bài viết…')
      Promise.all([getModerationPosts({ page, size: 10, search: query.trim() }), getModerationPostStats()])
        .then(([listResponse, statsResponse]) => {
          if (!active) return
          setItems(listResponse.result?.items || [])
          setTotal(listResponse.result?.totalElements || 0)
          setStats(statsResponse.result || null)
          setError('')
        })
        .catch((requestError) => active && setError(requestError.message))
        .finally(() => active && setBusy(''))
    }, query ? 250 : 0)
    return () => { active = false; clearTimeout(timer) }
  }, [page, query, reload])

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

  const openDetail = async (item) => {
    setBusy('Đang mở bài viết…')
    try { setDetail((await getModerationPost(item.id)).result) } catch (requestError) { setError(requestError.message) } finally { setBusy('') }
  }

  const action = async (id, type, actionReason = '') => {
    setBusy(type === 'APPROVED' ? 'Đang phê duyệt bài viết…' : 'Đang cập nhật bài viết…')
    try {
      await moderatePost(id, type, actionReason)
      setNotice(type === 'APPROVED' ? 'Đã phê duyệt bài viết.' : 'Đã từ chối bài viết.')
      setDetail(null)
      setRejecting(null)
      setReason('')
      setReload((value) => value + 1)
    } catch (requestError) { setError(requestError.message) } finally { setBusy('') }
  }

  const submitReject = (event) => {
    event.preventDefault()
    if (!reason.trim()) return
    action(rejecting.id, 'REJECTED', reason.trim())
  }

  return <div className="admin-moderation admin-post-moderation">
    {busy && <LoadingOverlay message={busy} />}
    {!detail && <>
    <div className="admin-moderation-stats">
      <article><div><small>Chờ duyệt</small><strong>{formatAdminNumber(stats?.pending)}</strong></div><span>▣</span></article>
      <article><div><small>Đã duyệt hôm nay</small><strong className="is-blue">{formatAdminNumber(stats?.approvedToday)}</strong></div><span>✓</span></article>
      <article><div><small>Từ chối hôm nay</small><strong className="is-red">{formatAdminNumber(stats?.rejectedToday)}</strong></div><span>×</span></article>
      <article><div><small>Tổng bài viết</small><strong>{formatAdminNumber(stats?.total)}</strong></div><span>▤</span></article>
    </div>
    <section className="admin-moderation-panel">
      <div className="admin-moderation-toolbar">
        <label className="admin-moderation-search"><AdminIcon name="search" /><input aria-label="Tìm kiếm bài viết" placeholder="Tìm nội dung hoặc người đăng…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} /></label>
        <span className="admin-selected-count">{formatAdminNumber(total)} bài viết đang chờ xử lý</span>
      </div>
      {notice && <p className="admin-success" role="status">{notice}</p>}
      {error && <p className="admin-error" role="alert">{error} <button type="button" onClick={() => setReload((value) => value + 1)}>Thử lại</button></p>}
      <div className="admin-moderation-table-scroll">
        <table className="admin-moderation-table">
          <thead><tr><th>BÀI VIẾT</th><th>NGƯỜI ĐĂNG</th><th>ĐÍNH KÈM</th><th>PHẠM VI</th><th>NGÀY GỬI</th><th>THAO TÁC</th></tr></thead>
          <tbody>{items.length ? items.map((item) => <tr key={item.id}>
            <td><div className="moderation-document"><span className="moderation-file-type-badge post">POST</span><b>{item.content?.trim() || 'Bài viết có tệp đính kèm'}</b></div></td>
            <td><div className="moderation-uploader"><b>{item.authorName}</b><small>{item.authorEmail}</small></div></td>
            <td>{item.imageCount || 0} ảnh · {item.documentCount || 0} tài liệu</td>
            <td><span className="admin-badge">{visibilityLabels[item.visibility] || item.visibility}</span></td>
            <td>{formatDate(item.reviewSubmittedAt || item.createdAt)}</td>
            <td><button className="moderation-action" type="button" onClick={() => openDetail(item)}>Kiểm duyệt</button></td>
          </tr>) : <tr><td colSpan="6" className="admin-empty">Không có bài viết đang chờ duyệt.</td></tr>}</tbody>
        </table>
      </div>
      <Pagination page={page} total={total} size={10} onChange={setPage} />
    </section>
    </>}
    {detail && <section className="admin-post-review-screen" aria-labelledby="post-review-title">
      <header className="admin-post-review-screen__topbar">
        <button className="admin-post-back-button" type="button" onClick={() => setDetail(null)}>← <span>Quay lại danh sách</span></button>
        <div><span className="admin-post-review-eyebrow">KIỂM DUYỆT NỘI DUNG</span><h1 id="post-review-title">Bài viết của {detail.authorName || 'người dùng EduShare'}</h1></div>
        <span className="admin-post-review-state">{labels[detail.versionStatus] || detail.versionStatus || 'Chờ duyệt'}</span>
      </header>
      <div className="admin-post-review-layout">
        <main className="admin-post-review-main">
          <article className="admin-post-facebook-card">
            <header className="admin-post-facebook-header">
              <span className="admin-post-avatar" aria-hidden="true">{getInitials(detail.authorName)}</span>
              <div><b>{detail.authorName || 'Người dùng EduShare'}</b><small>{visibilityLabels[detail.visibility] || detail.visibility || 'Công khai'} · gửi {formatDate(detail.reviewSubmittedAt || detail.createdAt)}</small></div>
            </header>
            <div className="admin-post-facebook-copy">{detail.content || 'Bài viết không có nội dung văn bản.'}</div>
            {detail.images?.length > 0 && <section className="admin-post-review-section"><h2>Hình ảnh ({detail.images.length})</h2><div className="admin-post-image-grid">{detail.images.map((image) => image.imageUrl && <img key={image.id} src={image.imageUrl} alt="Ảnh đính kèm bài viết" />)}</div></section>}
            <footer className="admin-post-facebook-footer"><span>{detail.images?.length || 0} ảnh</span><span>{detail.documents?.length || 0} tài liệu</span><span>{detail.authorEmail}</span></footer>
          </article>
        </main>
        <aside className="admin-post-review-aside">
          <section className="admin-post-review-card"><header><div><span className="admin-post-review-eyebrow">TÀI LIỆU ĐÍNH KÈM</span><h2>Bản xem trước</h2></div><span className="admin-post-attachment-count">{detail.documents?.length || 0}</span></header>
            {detail.documents?.length > 0 ? <div className="admin-post-document-previews">
              {detail.documents.map((attachment) => {
                const preview = documentPreviews[attachment.id]
                return <article className="admin-post-document-preview" key={attachment.id}>
                  <header><div><b>{attachment.title || attachment.fileName || 'Tài liệu đính kèm'}</b><small>{attachment.fileName || attachment.fileType || 'Tài liệu'}</small></div><span>{attachment.fileType || 'FILE'}</span></header>
                  {preview?.status === 'ready' && <iframe title={`Bản xem trước ${attachment.title || attachment.fileName || attachment.id}`} src={preview.url} />}
                  {preview?.status === 'pending' && <div className="admin-post-preview-placeholder">Đang tạo bản xem trước…</div>}
                  {preview?.status === 'error' && <div className="admin-post-preview-placeholder">Chưa có bản xem trước tài liệu.</div>}
                  {!preview && <div className="admin-post-preview-placeholder">Đang tải bản xem trước…</div>}
                </article>
              })}
            </div> : <p className="admin-post-review-empty">Bài viết này không có tài liệu đính kèm.</p>}
          </section>
          <section className="admin-post-review-card admin-post-review-decision"><span className="admin-post-review-eyebrow">QUYẾT ĐỊNH KIỂM DUYỆT</span><p>Kiểm tra nội dung, hình ảnh và tài liệu trước khi quyết định.</p><div className="admin-post-detail__actions"><button type="button" onClick={() => { setRejecting(detail); setDetail(null); setReason('') }}>Từ chối</button><button className="admin-primary" type="button" onClick={() => action(detail.id, 'APPROVED')}>Phê duyệt bài viết</button></div></section>
        </aside>
      </div>
    </section>}
    {rejecting && <Modal title="Từ chối bài viết" onClose={() => setRejecting(null)} busy={Boolean(busy)}><form className="moderation-reject-form" onSubmit={submitReject}><p>Nhập lý do để người đăng biết cách điều chỉnh bài viết.</p><label htmlFor="post-reject-reason">Lý do từ chối *</label><textarea id="post-reject-reason" rows="5" maxLength="1000" value={reason} onChange={(event) => setReason(event.target.value)} /><div className="moderation-reject-meta"><small>{reason.length}/1000</small></div><button className="admin-primary" disabled={!reason.trim()} type="submit">Xác nhận từ chối</button></form></Modal>}
  </div>
}
