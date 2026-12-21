import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import BrandMark from '../components/BrandMark'
import { deleteMyDocument, getMyDocumentDetail } from '../services/documentApi'
import { formatDocumentDate, formatDocumentNumber, formatDocumentSize, documentTypes } from '../services/documentDisplay'
import '../styles/my-document-detail.css'
import '../styles/my-document-history.css'
import '../styles/my-document-detail-readable.css'

function DetailIcon({ name, size = 18 }) {
  const paths = {
    file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h4M9 13h6M9 17h6" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    alert: <><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 9v5M12 17h.01" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    download: <><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" />,
    comment: <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" />,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9.8 9a2.3 2.3 0 1 1 3.7 1.8c-.9.7-1.5 1-1.5 2.2M12 16h.01" /></>,
    trash: <><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /></>,
  }
  return <svg aria-hidden="true" fill="none" height={size} viewBox="0 0 24 24" width={size} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">{paths[name]}</svg>
}

const statusMeta = {
  APPROVED: { label: 'Đã duyệt', tone: 'approved' },
  PENDING: { label: 'Chờ duyệt', tone: 'pending' },
  REJECTED: { label: 'Bị từ chối', tone: 'rejected' },
  HIDDEN: { label: 'Đã ẩn', tone: 'hidden' },
  ARCHIVED: { label: 'Đã ẩn', tone: 'hidden' },
  DRAFT: { label: 'Cần gửi duyệt', tone: 'pending' },
}

const versionStatusLabels = {
  APPROVED: 'Đã duyệt',
  PENDING: 'Chờ duyệt',
  PENDING_REVIEW: 'Chờ duyệt',
  REJECTED: 'Từ chối',
  DRAFT: 'Chưa gửi duyệt',
}

const actionMeta = {
  UPLOADED: { label: 'Gửi tài liệu thành công', tone: 'uploaded' },
  VIRUS_SCANNED: { label: 'Quét virus thành công', tone: 'scanned' },
  VIRUS_DETECTED: { label: 'Phát hiện tệp không an toàn', tone: 'rejected' },
  VIRUS_SCANNING: { label: 'Đang quét virus', tone: 'scanning' },
  PENDING_REVIEW: { label: 'Đang chờ duyệt', tone: 'pending' },
  APPROVED: { label: 'Đã duyệt', tone: 'approved' },
  REJECTED: { label: 'Từ chối', tone: 'rejected' },
  HIDDEN: { label: 'Đã ẩn', tone: 'hidden' },
}

export default function MyDocumentDetailPage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const cancelDeleteRef = useRef(null)

  useEffect(() => {
    let active = true
    getMyDocumentDetail(id)
      .then((response) => active && setDetail(response.result))
      .catch((requestError) => active && setError(requestError.message || 'Không thể tải chi tiết tài liệu.'))
    return () => { active = false }
  }, [id])

  useEffect(() => {
    if (!confirmDeleteOpen) return undefined
    cancelDeleteRef.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !deleting) {
        setConfirmDeleteOpen(false)
        setDeleteError('')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmDeleteOpen, deleting])

  const hasPermissionList = Array.isArray(currentUser?.permissions)
  const canDelete = !currentUser
    || !hasPermissionList
    || currentUser.permissions.includes('DOCUMENT_DELETE_OWN')
    || currentUser.permissions.includes('DOCUMENT_DELETE_ANY')
    || (currentUser.roles || []).includes('ADMIN')

  const handleConfirmDelete = async () => {
    if (deleting) return
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteMyDocument(id)
      navigate('/my-documents', { replace: true })
    } catch (requestError) {
      setDeleteError(requestError.message || 'Không thể xóa tài liệu. Vui lòng thử lại.')
      setDeleting(false)
    }
  }

  const document = detail?.document
  const status = statusMeta[document?.status] || statusMeta.PENDING
  const moderationReasonEntry = useMemo(() => {
    if (document?.status === 'HIDDEN' || document?.status === 'ARCHIVED') {
      return detail?.history?.find((item) => item.action === 'HIDDEN' && item.reason) || null
    }
    return detail?.history?.find((item) => ['REJECTED', 'VIRUS_DETECTED'].includes(item.action) && item.reason) || null
  }, [detail?.history, document?.status])
  const latestReason = (document?.status === 'REJECTED' || document?.status === 'HIDDEN' || document?.status === 'ARCHIVED')
    ? moderationReasonEntry?.reason || document.moderationReason || ''
    : ''
  const timeline = useMemo(() => [...(detail?.history || [])].sort((a, b) => {
    const priority = { APPROVED: 4, REJECTED: 4, HIDDEN: 4, PENDING_REVIEW: 3, VIRUS_SCANNED: 2, VIRUS_DETECTED: 2, VIRUS_SCANNING: 2, UPLOADED: 1 }
    return (priority[b.action] || 0) - (priority[a.action] || 0) || new Date(b.createdAt) - new Date(a.createdAt)
  }), [detail?.history])

  return (
    <div className="my-document-detail-page">
      <HomeHeader authenticated={authenticated} currentUser={currentUser} onLogout={onLogout} searchInput={search} onSearchChange={(event) => setSearch(event.target.value)} onSearchSubmit={(event) => event.preventDefault()} />
      <main className="my-document-detail-main">
        <nav className="my-detail-breadcrumb" aria-label="Đường dẫn"><Link to="/my-documents">Tài liệu của tôi</Link><span>›</span><span>Chi tiết tài liệu</span></nav>
        {error ? <div className="my-detail-message" role="alert">{error}<button type="button" onClick={() => window.location.reload()}>Thử lại</button></div> : !document ? <div className="my-detail-message" role="status">Đang tải chi tiết tài liệu…</div> : (
          <>
            <header className="my-detail-heading"><div><div className="my-detail-tags"><span className="my-detail-subject-tag">▣ {document.subjectName || document.subjectCode || 'Chưa cập nhật'}</span><span className={`my-detail-status-tag my-detail-status-tag--${status.tone}`}>● {status.label}</span></div><h1>Trạng thái tài liệu &amp; Kiểm duyệt chi tiết</h1></div><div className="my-detail-actions">{canDelete && <button className="my-detail-delete" onClick={() => { setDeleteError(''); setConfirmDeleteOpen(true) }} type="button"><DetailIcon name="trash" size={15} /> Xóa tài liệu</button>}<button className="my-detail-edit" onClick={() => navigate(`/my-documents/${id}/edit`)} type="button"><DetailIcon name="edit" size={15} /> Chỉnh sửa</button></div></header>

            {document.status !== 'APPROVED' ? <section className={`my-detail-status-banner my-detail-status-banner--${status.tone}`}><span><DetailIcon name={document.status === 'REJECTED' || document.status === 'HIDDEN' || document.status === 'ARCHIVED' ? 'alert' : 'clock'} size={20} /></span><div><strong>{document.status === 'REJECTED' ? 'Hội đồng biên tập yêu cầu chỉnh sửa' : document.status === 'HIDDEN' || document.status === 'ARCHIVED' ? 'Tài liệu đang bị ẩn bởi quản trị viên' : document.status === 'DRAFT' ? 'Tài liệu chưa được gửi duyệt' : 'Tài liệu đang chờ hội đồng biên tập duyệt'}</strong><small>{document.status === 'REJECTED' ? 'Cần xử lý trước khi phê duyệt lưu hành' : document.status === 'HIDDEN' || document.status === 'ARCHIVED' ? 'Tài liệu hiện không hiển thị công khai trong kho học liệu EduShare' : document.status === 'DRAFT' ? 'Chọn Chỉnh sửa để gửi tài liệu duyệt' : 'Tài liệu sẽ hiển thị công khai sau khi được duyệt'}</small></div></section> : <section className="my-detail-status-banner my-detail-status-banner--approved"><span><DetailIcon name="check" size={20} /></span><div><strong>Tài liệu đã được duyệt</strong><small>Tài liệu đang được hiển thị trong kho học liệu EduShare</small></div></section>}

            {latestReason && <section className="my-detail-reason"><div className="my-detail-card-title"><span><DetailIcon name="file" size={16} /></span><strong>Lý do chi tiết từ kiểm duyệt viên:</strong></div><p>“{latestReason}”</p><small>♙ Người thẩm định: {moderationReasonEntry?.moderatorName || 'Hội đồng biên tập'}</small></section>}

            <div className="my-detail-layout"><div className="my-detail-content">
              <section className="my-detail-card my-detail-summary"><div className="my-detail-card-heading"><div><span className="my-detail-card-icon"><DetailIcon name="file" size={20} /></span><div><h2>Tóm tắt tài liệu</h2><p>{document.fileType || 'FILE'} <i>•</i> {formatDocumentSize(document.fileSize)} <i>•</i> {document.pageCount ? `${document.pageCount} trang` : 'Tài liệu học tập'}</p></div></div><BrandMark horizontal /></div><div className="my-detail-info-grid"><div><small>Tên tài liệu</small><strong>{document.title}</strong></div><div><small>Môn học &amp; Mã học phần</small><Link to={`/explore?query=${encodeURIComponent(document.subjectCode || document.subjectName || '')}`}>{document.subjectName || 'Chưa cập nhật'} ({document.subjectCode || '—'})</Link></div><div><small>Loại tài liệu</small><strong>{documentTypes[document.documentType] || document.documentType || 'Tài liệu'}</strong></div><div><small>Ngày tải lên</small><strong>{formatDocumentDate(document.createdAt)}</strong></div></div><div className="my-detail-file-row"><span className="my-detail-file-icon">PDF</span><div><strong>{document.fileName}</strong><small><span /> {document.status === 'APPROVED' ? 'Đã được duyệt và lưu trong kho học liệu' : document.status === 'HIDDEN' || document.status === 'ARCHIVED' ? 'Tài liệu hiện đang bị ẩn khỏi kho học liệu' : 'Đã tải lên thành công và đang lưu trữ tạm'}</small></div><button type="button">◉ Xem trước</button><button aria-label="Tải tài liệu" type="button"><DetailIcon name="download" size={16} /></button></div></section>

              {(document.status === 'APPROVED' || document.published) && <section className="my-detail-card my-detail-interactions"><div className="my-detail-card-title"><span><DetailIcon name="file" size={16} /></span><h2>Thống kê tương tác của tài liệu</h2></div><div className="my-detail-metrics"><div><small>Lượt xem</small><strong>{formatDocumentNumber(document.viewCount || 0)}</strong><em>↗ Lượt xem hiện tại</em></div><div><small>Tải xuống</small><strong>{formatDocumentNumber(document.downloadCount || 0)}</strong><em>{document.downloadCount ? 'Đang được lưu' : 'Chưa có lượt tải'}</em></div><div><small>Đánh giá</small><strong>{detail.averageRating ? `${detail.averageRating.toFixed(1)} ★` : '—'}</strong><em>{detail.ratingCount} lượt đánh giá</em></div><div><small>Thảo luận</small><strong>{formatDocumentNumber(detail.commentCount || 0)}</strong><em>Ý kiến đóng góp</em></div></div></section>}
              {(document.status === 'APPROVED' || document.published) && <section className="my-detail-card"><div className="my-detail-card-title"><span><DetailIcon name="file" size={16} /></span><h2>Nội dung mô tả</h2></div><p className="my-detail-description">{document.description || 'Tài liệu chưa có mô tả.'}</p></section>}
            </div><aside className="my-detail-aside"><section className="my-detail-card my-detail-history"><div className="my-detail-card-title"><span><DetailIcon name="clock" size={17} /></span><h2>Lịch sử kiểm duyệt</h2></div>{timeline.length ? <ol>{timeline.map((item) => { const meta = actionMeta[item.action] || actionMeta.HIDDEN; return <li key={item.id}><span className={`my-detail-history-dot my-detail-history-dot--${meta.tone}`} /><div><time dateTime={item.createdAt}>{formatDetailDateTime(item.createdAt)}</time><strong>{meta.label}</strong>{item.reason && <p>{item.reason}</p>}<small>{item.moderatorName}</small></div></li> })}</ol> : <p className="my-detail-muted">Chưa có lịch sử kiểm duyệt.</p>}</section><section className="my-detail-card my-detail-versions"><div className="my-detail-card-title"><span><DetailIcon name="file" size={17} /></span><h2>Các phiên bản</h2></div>{detail.versions?.length ? <ul>{detail.versions.map((version) => <li key={version.id}><div><strong>V{version.versionNumber} · {version.title}</strong><small>{formatDetailDateTime(version.createdAt)}</small></div><span className={`my-detail-version-status my-detail-version-status--${String(version.status || '').toLowerCase()}`}>{versionStatusLabels[version.status] || 'Bản nháp'}</span></li>)}</ul> : <p className="my-detail-muted">Chưa có phiên bản.</p>}</section><section className="my-detail-card my-detail-help"><div className="my-detail-card-title"><span><DetailIcon name="help" size={17} /></span><h2>Cần trợ giúp thêm?</h2></div><p>Nếu có bất kỳ thắc mắc hoặc cần giải trình thêm về tài liệu, bạn có thể phản hồi trực tiếp đến ban kiểm duyệt.</p><a href="mailto:kiemduyet@edushare.edu.vn">✉ kiemduyet@edushare.edu.vn</a></section><section className="my-detail-tip">💡 <strong>Mẹo phê duyệt nhanh</strong><p>Tài liệu nên có mục lục rõ ràng và nội dung đầy đủ để được thông qua trong vòng 24h làm việc.</p></section></aside></div>
            {document.status === 'APPROVED' && <section className="my-detail-card my-detail-related"><div className="my-detail-card-title"><span><DetailIcon name="file" size={16} /></span><h2>Tài liệu liên quan</h2></div><div className="my-detail-related-grid">{detail.relatedDocuments.length ? detail.relatedDocuments.map((item) => <Link key={item.id} to={`/my-documents/${item.id}`}><strong>{item.title}</strong><small>{item.subjectName || item.subjectCode} · {formatDocumentSize(item.fileSize)}</small></Link>) : <p className="my-detail-muted">Chưa có tài liệu liên quan.</p>}</div></section>}
          </>
        )}
      </main>
      {confirmDeleteOpen && document && (
        <div
          className="my-detail-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setConfirmDeleteOpen(false)
              setDeleteError('')
            }
          }}
        >
          <section
            className="my-detail-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="my-detail-delete-title"
            aria-describedby="my-detail-delete-description"
          >
            <h2 id="my-detail-delete-title">Xác nhận xóa tài liệu</h2>
            <p id="my-detail-delete-description">
              Bạn có chắc chắn muốn xóa tài liệu <strong>“{document.title}”</strong>? Tài liệu sẽ bị gỡ khỏi danh sách tài liệu của tôi và không còn hiển thị trên hệ thống.
            </p>
            {deleteError && <p className="my-detail-dialog-error" role="alert">{deleteError}</p>}
            <div className="my-detail-dialog-actions">
              <button
                ref={cancelDeleteRef}
                type="button"
                className="my-detail-dialog-cancel"
                disabled={deleting}
                onClick={() => { setConfirmDeleteOpen(false); setDeleteError('') }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="my-detail-dialog-confirm"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? 'Đang xóa…' : 'Xác nhận xóa'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function formatDetailDateTime(value) {
  if (!value) return 'Chưa xác định'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Chưa xác định'
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date).replace(',', ' ·')
}
