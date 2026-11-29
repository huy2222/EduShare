import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ProfileIcon, ProfileShell } from './ProfilePages'
import { useNotifications } from '../components/NotificationProvider'
import { getMyDocuments } from '../services/documentApi'
import '../styles/workspace.css'
import '../styles/my-documents.css'
import '../styles/my-documents-readable.css'

const myDocumentItems = [
  { id: 1, code: 'INT2204', status: 'approved', statusLabel: 'Đã duyệt', title: 'Tổng hợp lý thuyết & Bài tập Cấu trúc dữ liệu và Giải thuật', subject: 'Cấu trúc dữ liệu', updated: 'Cập nhật: 12/03/2024', pages: '48 Trang PDF', description: 'Toàn bộ thuật toán sắp xếp nâng cao, cây nhị phân AVL, đồ thị Dijkstra và tổng hợp đề thi mẫu học kỳ các năm.', downloads: '1,245 lượt tải', type: 'PDF' },
  { id: 2, code: 'PHY101', status: 'pending', statusLabel: 'Chờ duyệt', title: 'Đề thi giữa kỳ Vật lý đại cương 1 có đáp án chi tiết (2023–2024)', subject: 'Vật lý đại cương', updated: 'Gửi lúc: Hôm nay, 09:15', pages: '22 Trang PDF', description: 'Đề chính thức Viện Vật lý kỹ thuật kèm đáp án giải tay chi tiết các bài toán cơ học chuyển động và nhiệt học.', downloads: 'Đang chờ ban kiểm duyệt', type: 'PDF' },
  { id: 3, code: 'ENG201', status: 'rejected', statusLabel: 'Bị từ chối', title: 'Giáo trình Tiếng Anh công nghệ thông tin quốc tế', subject: 'Tiếng Anh chuyên ngành', updated: 'Từ chối: 10/03/2024', pages: '110 Trang PDF', description: '', downloads: 'Cần cập nhật lại', type: 'PDF', reason: 'Tài liệu có dấu hiệu vi phạm bản quyền xuất bản… Cần cập nhật.' },
  { id: 4, code: 'INT3306', status: 'approved', statusLabel: 'Đã duyệt', title: 'Tài liệu ôn tập SQL nâng cao & Tối ưu hóa truy vấn', subject: 'Cơ sở dữ liệu nâng cao', updated: 'Cập nhật: 05/03/2024', pages: '36 Trang PDF', description: 'Cẩm nang thực chiến về Indexing, Execution Plan, Transaction Isolation Level và Trigger trong hệ quản trị...', downloads: '890 lượt tải', type: 'PDF' },
  { id: 5, code: 'MAT2101', status: 'approved', statusLabel: 'Đã duyệt', title: 'Công thức toán học & Bài tập mẫu Xác suất Thống kê', subject: 'Xác suất thống kê', updated: 'Cập nhật: 28/02/2024', pages: '64 Trang PDF', description: 'Bảng tra cứu phân phối chuẩn, Poisson, nhị thức kèm theo 150 câu hỏi trắc nghiệm ôn thi có lời giải chi tiết...', downloads: '2,150 lượt tải', type: 'PDF' },
  { id: 6, code: 'ARC102', status: 'pending', statusLabel: 'Chờ duyệt', title: 'Bộ bản vẽ mẫu AutoCAD & Hướng dẫn dựng hình 3D', subject: 'Kiến trúc & Đồ họa', updated: 'Gửi lúc: Hôm qua, 16:40', pages: '145 MB ZIP', description: 'Tập hợp các layout mặt bằng kiến trúc dân dụng, thư viện dynamic block và video thực hành render phối cảnh.', downloads: 'Chờ kiểm duyệt', type: 'ZIP' },
]

const MY_DOCUMENT_PAGE_SIZE = 6

function MyDocumentIcon({ name, size = 16 }) {
  const paths = {
    upload: <><path d="M12 16V4" /><path d="m7 9 5-5 5 5" /><path d="M5 20h14" /></>,
    file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h4" /><path d="M9 13h6M9 17h6" /></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" />,
    grid: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M9 7V4h6v3M6 7l1 14h10l1-14" /></>,
  }
  return <svg aria-hidden="true" fill="none" height={size} viewBox="0 0 24 24" width={size} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">{paths[name]}</svg>
}

export function MyDocumentsPage({ authenticated = false, onLogout = () => {} }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('newest')
  const [view, setView] = useState('grid')
  const [documents, setDocuments] = useState([])
  const [page, setPage] = useState(0)
  const [pageData, setPageData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const visibleDocuments = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('vi')
    return documents
      .filter((item) => filter === 'all' || item.status === filter)
      .filter((item) => !normalized || `${item.title} ${item.code} ${item.subject}`.toLocaleLowerCase('vi').includes(normalized))
      .sort((a, b) => sort === 'name' ? a.title.localeCompare(b.title, 'vi') : b.id - a.id)
  }, [documents, filter, query, sort])

  useEffect(() => {
    let active = true
    setLoading(true)
    getMyDocuments(page, MY_DOCUMENT_PAGE_SIZE)
      .then((response) => {
        if (!active) return
        setPageData(response.result || null)
        setDocuments((response.result?.items || []).map(normalizeMyDocument))
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Không thể tải danh sách tài liệu của bạn.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [page])

  const statusCounts = pageData?.statusCounts || {}
  const totalPages = Math.max(1, Math.ceil((pageData?.totalElements || 0) / MY_DOCUMENT_PAGE_SIZE))
  const countFor = (status) => status === 'all'
    ? pageData?.totalElements || 0
    : statusCounts[status.toUpperCase()] || 0

  return (
    <ProfileShell activeSidebar="documents" authenticated={authenticated} onLogout={onLogout}>
      <section className="my-documents-heading">
        <div><span className="my-documents-eyebrow">QUẢN LÝ CÁ NHÂN</span><h1>Tài liệu của tôi</h1><p>Quản lý, theo dõi trạng thái và cập nhật các tài liệu học tập bạn đã chia sẻ lên cộng đồng.</p></div>
        <Link className="my-documents-upload" to="/upload"><MyDocumentIcon name="upload" size={17} /> Đăng tải tài liệu mới</Link>
      </section>

      <section className="my-document-stats" aria-label="Thống kê tài liệu">
        <article><span className="my-document-stat-icon my-document-stat-icon--blue"><MyDocumentIcon name="file" size={23} /></span><div><small>Tổng tài liệu</small><strong>{documents.length}</strong></div></article>
        <article><span className="my-document-stat-icon my-document-stat-icon--green"><ProfileIcon name="graduation" size={23} /></span><div><small>Đã duyệt</small><strong>{documents.filter((item) => item.status === 'approved').length}</strong></div></article>
        <article><span className="my-document-stat-icon my-document-stat-icon--amber"><ProfileIcon name="calendar" size={23} /></span><div><small>Chờ duyệt</small><strong>{documents.filter((item) => item.status === 'pending').length}</strong></div></article>
        <article><span className="my-document-stat-icon my-document-stat-icon--red"><ProfileIcon name="info" size={23} /></span><div><small>Bị từ chối</small><strong>{documents.filter((item) => item.status === 'rejected').length}</strong></div></article>
      </section>

      <section className="my-documents-panel">
        <div className="my-documents-toolbar">
          <div className="my-document-tabs" role="tablist" aria-label="Lọc trạng thái tài liệu">
            {[['all', 'Tất cả'], ['approved', 'Đã duyệt'], ['pending', 'Chờ duyệt'], ['rejected', 'Bị từ chối']].map(([key, label]) => <button aria-selected={filter === key} className={filter === key ? 'is-active' : ''} key={key} onClick={() => { setFilter(key); setPage(0) }} role="tab" type="button">{label} ({countFor(key)})</button>)}
          </div>
          <div className="my-document-controls">
            <label className="my-document-search"><WorkspaceIcon name="search" size={16} /><input aria-label="Tìm tài liệu đã tải" onChange={(event) => { setQuery(event.target.value); setPage(0) }} placeholder="Tìm tài liệu đã tải..." type="search" value={query} /></label>
            <select aria-label="Sắp xếp tài liệu" onChange={(event) => setSort(event.target.value)} value={sort}><option value="newest">Mới nhất</option><option value="name">Tên A–Z</option></select>
            <button aria-label="Đổi kiểu hiển thị" className="my-document-view-toggle" onClick={() => setView(view === 'grid' ? 'list' : 'grid')} type="button"><MyDocumentIcon name="grid" size={17} /></button>
          </div>
        </div>

        {loading && <div className="my-document-empty">Đang tải tài liệu của bạn…</div>}
        {!loading && error && <div className="my-document-empty" role="alert">{error}</div>}
        {!loading && !error && <div className={`my-document-grid ${view === 'list' ? 'my-document-grid--list' : ''}`}>
          {visibleDocuments.map((item) => <article aria-label={`Mở chi tiết ${item.title}`} className={`my-document-card my-document-card--${item.status}`} key={item.id} onClick={() => navigate(`/my-documents/${item.id}`)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') navigate(`/my-documents/${item.id}`) }} role="link" tabIndex={0}>
            <header><div><span className="my-document-code">{item.code}</span><span className={`my-document-status my-document-status--${item.status}`}>{item.statusLabel}</span></div><span className="my-document-pages"><MyDocumentIcon name="file" size={13} /> {item.pages}</span></header>
            <p className="my-document-meta"><ProfileIcon name="graduation" size={13} /> {item.subject} <i>•</i> {item.updated}</p>
            <h2>{item.title}</h2>
            <footer><div className="my-document-footer-copy-wrap">{item.status === 'approved' ? <div aria-label="Thống kê tài liệu" className="my-document-approved-metrics"><span title="Lượt xem"><WorkspaceIcon name="eye" size={16} /> {item.viewCount || 0}</span><span title="Lượt tải"><ProfileIcon name="download" size={16} /> {item.downloadCount || 0}</span><span title="Đánh giá"><MyDocumentIcon name="star" size={16} /> {item.averageRating ? item.averageRating.toFixed(1) : '—'} ({item.ratingCount || 0})</span><span title="Thảo luận"><WorkspaceIcon name="comment" size={16} /> {item.commentCount || 0}</span></div> : <span className={`my-document-footer-copy my-document-footer-copy--${item.status}`}>{item.status === 'pending' ? '◌ Đang chờ ban kiểm duyệt' : '⚠ Cần cập nhật lại'}</span>}</div><Link className="my-document-detail-link" onClick={(event) => event.stopPropagation()} to={`/my-documents/${item.id}`}>Xem chi tiết</Link></footer>
          </article>)}
        </div>}
        {!loading && !error && visibleDocuments.length === 0 && <div className="my-document-empty">Không tìm thấy tài liệu phù hợp.</div>}
        <footer className="my-document-pagination"><span>Hiển thị <strong>{pageData?.totalElements ? `${page * MY_DOCUMENT_PAGE_SIZE + 1} - ${Math.min((page + 1) * MY_DOCUMENT_PAGE_SIZE, pageData.totalElements)}` : '0'}</strong> trong tổng số <strong>{pageData?.totalElements || 0}</strong> tài liệu đã tải lên</span><nav aria-label="Phân trang"><button aria-label="Trang trước" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))} type="button">‹</button>{Array.from({ length: totalPages }, (_, index) => index).slice(0, 5).map((index) => <button aria-current={page === index ? 'page' : undefined} key={index} onClick={() => setPage(index)} type="button">{index + 1}</button>)}<button aria-label="Trang sau" disabled={page >= totalPages - 1} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))} type="button">›</button></nav></footer>
      </section>
    </ProfileShell>
  )
}

function normalizeMyDocument(item) {
  const statusMap = { APPROVED: 'approved', PENDING: 'pending', REJECTED: 'rejected' }
  const status = statusMap[item.status] || 'pending'
  return {
    ...item,
    code: item.code || item.subjectCode || '—',
    subject: item.subjectName || item.subjectCode || 'Chưa cập nhật',
    updated: status === 'approved'
      ? `Cập nhật: ${formatMyDocumentDate(item.updatedAt || item.createdAt)}`
      : status === 'rejected'
        ? `Từ chối: ${formatMyDocumentDate(item.updatedAt || item.createdAt)}`
        : `Gửi lúc: ${formatMyDocumentDate(item.createdAt)}`,
    pages: `${formatMyDocumentSize(item.fileSize)} ${item.fileType || ''}`.trim(),
    downloads: `${(item.downloadCount || 0).toLocaleString('vi-VN')} lượt tải`,
    averageRating: item.averageRating || 0,
    ratingCount: item.ratingCount || 0,
    commentCount: item.commentCount || 0,
    viewCount: item.viewCount || 0,
    status,
    statusLabel: status === 'approved' ? 'Đã duyệt' : status === 'rejected' ? 'Bị từ chối' : 'Chờ duyệt',
    reason: item.moderationReason || '',
    description: item.description || '',
    type: item.fileType || 'FILE',
  }
}

function formatMyDocumentDate(value) {
  if (!value) return 'Chưa cập nhật'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

function formatMyDocumentSize(bytes) {
  if (!bytes) return '0 B'
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

const downloadItems = [
  { type: 'PDF', tone: 'red', title: 'Giáo trình Lập trình Web nâng cao - ReactJS & NodeJS', subject: 'Công nghệ thông tin', size: '15.4 MB', time: 'Đã tải 2 giờ trước' },
  { type: 'DOC', tone: 'blue', title: 'Đề thi cuối kỳ Toán cao cấp A1 (Có lời giải chi tiết)', subject: 'Toán học', size: '2.1 MB', time: 'Đã tải Hôm qua' },
  { type: 'ZIP', tone: 'sky', title: 'Source code bài tập lớn Cơ sở dữ liệu - Quản lý thư viện', subject: 'Công nghệ thông tin', size: '48.5 MB', time: 'Đã tải 3 ngày trước' },
  { type: 'PDF', tone: 'red', title: 'Slide bài giảng Kinh tế chính trị Mác - Lênin (Chương 1 đến 5)', subject: 'Triết học', size: '8.2 MB', time: 'Đã tải 5 ngày trước' },
]

function WorkspaceIcon({ name, size = 18 }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v6l4 2" /></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></>,
    check: <path d="m7 12 3 3 7-7" />,
    comment: <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" />,
    alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 17h.01" /></>,
    at: <><circle cx="12" cy="12" r="4" /><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" /></>,
    bookmark: <path d="M6 3h12v18l-6-4-6 4Z" />,
    doubleCheck: <><path d="m2 12 4 4L14 8" /><path d="m10 12 4 4 8-8" /></>,
  }

  return (
    <svg aria-hidden="true" fill="none" height={size} viewBox="0 0 24 24" width={size} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
      {paths[name]}
    </svg>
  )
}

export function DownloadHistoryPage({ authenticated = false, onLogout = () => {} }) {
  const [query, setQuery] = useState('')
  const visibleDownloads = downloadItems.filter((item) => item.title.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')))

  return (
    <ProfileShell activeSidebar="downloads" authenticated={authenticated} onLogout={onLogout}>
      <div className="workspace-heading">
        <h1>Lịch sử tải xuống</h1>
        <p>Xem lại và quản lý các tài liệu học tập bạn đã tải về máy</p>
      </div>

      <section className="download-stats" aria-label="Thống kê tải xuống">
        <article><span><ProfileIcon name="download" size={24} /></span><div><small>Tổng tài liệu đã tải</small><strong>24</strong></div></article>
        <article><span><ProfileIcon name="folder" size={24} /></span><div><small>Dung lượng đã dùng</small><strong>128 MB</strong></div></article>
        <article><span><WorkspaceIcon name="clock" size={24} /></span><div><small>Lần tải gần nhất</small><strong>Hôm nay</strong></div></article>
      </section>

      <section className="download-card">
        <div className="download-toolbar">
          <label><WorkspaceIcon name="search" size={17} /><input onChange={(event) => setQuery(event.target.value)} placeholder="Tìm trong lịch sử tải..." type="search" value={query} /></label>
          <div><button type="button">Tất cả môn học</button><button type="button">Tất cả định dạng</button><button type="button">Mới nhất</button></div>
        </div>

        <div className="download-list">
          {visibleDownloads.map((item) => (
            <article key={item.title}>
              <span className={`download-file-type download-file-type--${item.tone}`}>{item.type}</span>
              <div><h2>{item.title}</h2><p><ProfileIcon name="graduation" size={13} /> {item.subject} <i>•</i> {item.size} <i>•</i> {item.time}</p></div>
              <div className="download-row-actions"><button type="button"><WorkspaceIcon name="eye" size={16} /> Xem tài liệu</button><button type="button"><ProfileIcon name="download" size={16} /> Tải lại</button></div>
            </article>
          ))}
          {visibleDownloads.length === 0 && <p className="download-empty">Không tìm thấy tài liệu phù hợp.</p>}
        </div>

        <footer className="download-pagination">
          <span>Hiển thị 1-4 trong số 24 tài liệu</span>
          <nav aria-label="Phân trang"><button type="button">Trang trước</button><button className="download-pagination__active" type="button">1</button><button type="button">2</button><button type="button">3</button><button type="button">Trang sau</button></nav>
        </footer>
      </section>
    </ProfileShell>
  )
}

export function NotificationsPage({ authenticated = false, onLogout = () => {} }) {
  const [filter, setFilter] = useState('all')
  const [selectedNotificationId, setSelectedNotificationId] = useState(null)
  const navigate = useNavigate()
  const {
    notifications, unreadCount, loading, error,
    loadNotifications, markRead, markAllRead,
  } = useNotifications()

  useEffect(() => {
    loadNotifications()
  }, [loadNotifications])

  const visibleNotifications = useMemo(() => {
    if (filter === 'unread') return notifications.filter((notification) => !notification.read)
    if (filter === 'read') return notifications.filter((notification) => notification.read)
    return notifications
  }, [filter, notifications])

  const selectedNotification = notifications.find(
    (notification) => notification.id === selectedNotificationId,
  ) || null

  const display = (notification) => {
    const pending = notification.type === 'DOCUMENT_PENDING_REVIEW'
    const rejected = ['DOCUMENT_REJECTED', 'DOCUMENT_REJECTED_VIRUS'].includes(notification.type)
    return {
      type: pending ? 'update' : rejected ? 'warning' : 'approved',
      icon: pending ? 'bookmark' : rejected ? 'alert' : 'check',
      action: pending ? 'Mở hàng chờ duyệt' : notification.type === 'DOCUMENT_APPROVED' ? 'Xem tài liệu' : null,
      actionTone: rejected ? 'red' : 'blue',
      target: pending ? '/admin/moderation' : notification.type === 'DOCUMENT_APPROVED' ? `/documents/${notification.documentId}` : null,
    }
  }

  const openDetail = (notification) => {
    setSelectedNotificationId(notification.id)
    if (!notification.read) markRead(notification.id)
  }

  return (
    <ProfileShell activeSidebar="notifications" authenticated={authenticated} onLogout={onLogout}>
      <div className="notifications-heading">
        <div><h1>Thông báo</h1>{unreadCount > 0 && <span>{unreadCount} chưa đọc</span>}</div>
        <button disabled={unreadCount === 0} onClick={() => markAllRead()} type="button"><WorkspaceIcon name="doubleCheck" size={17} /> Đánh dấu tất cả là đã đọc</button>
      </div>

      <div className="notification-tabs" role="tablist" aria-label="Bộ lọc thông báo">
        <button className={filter === 'all' ? 'notification-tabs__active' : ''} onClick={() => setFilter('all')} role="tab" type="button">Tất cả ({notifications.length})</button>
        <button className={filter === 'unread' ? 'notification-tabs__active' : ''} onClick={() => setFilter('unread')} role="tab" type="button">Chưa đọc ({unreadCount})</button>
        <button className={filter === 'read' ? 'notification-tabs__active' : ''} onClick={() => setFilter('read')} role="tab" type="button">Đã đọc ({notifications.length - unreadCount})</button>
      </div>

      <section className="notification-list" aria-live="polite">
        {loading && notifications.length === 0 && <div className="notification-empty">Đang tải thông báo…</div>}
        {!loading && error && <div className="notification-empty" role="alert">{error}</div>}
        {visibleNotifications.map((notification) => {
          const view = display(notification)
          return (
            <article
              aria-label={`Xem chi tiết: ${notification.title}`}
              className={`notification-item notification-item--${view.type}${!notification.read ? ' notification-item--unread' : ''}`}
              key={notification.id}
              onClick={() => openDetail(notification)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  openDetail(notification)
                }
              }}
              role="button"
              tabIndex={0}
            >
              <span className="notification-item__icon"><WorkspaceIcon name={view.icon} size={21} /></span>
              <div>
                <header><h2>{notification.title}</h2><time>{formatNotificationTime(notification.createdAt)}</time>{!notification.read && <i aria-label="Chưa đọc" />}</header>
                <p>{notification.message}</p>
                <footer>{view.action && <button className={`notification-action notification-action--${view.actionTone}`} onClick={(event) => { event.stopPropagation(); markRead(notification.id); navigate(view.target) }} type="button">{view.action}</button>}{!notification.read && <button onClick={(event) => { event.stopPropagation(); markRead(notification.id) }} type="button">Đánh dấu đã đọc</button>}<button onClick={(event) => { event.stopPropagation(); openDetail(notification) }} type="button">Xem chi tiết</button></footer>
              </div>
            </article>
          )
        })}
        {!loading && !error && visibleNotifications.length === 0 && <div className="notification-empty">Không có thông báo trong mục này.</div>}
      </section>
      {selectedNotification && (
        <NotificationDetailModal
          notification={selectedNotification}
          onClose={() => setSelectedNotificationId(null)}
          onNavigate={(target) => {
            setSelectedNotificationId(null)
            navigate(target)
          }}
          view={display(selectedNotification)}
        />
      )}
    </ProfileShell>
  )
}

function NotificationDetailModal({ notification, view, onClose, onNavigate }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
    return () => {
      if (!dialog) return
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [])

  return (
    <dialog
      aria-labelledby="notification-detail-title"
      className={`notification-detail notification-detail--${view.type}`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      ref={dialogRef}
    >
      <div className="notification-detail__panel">
        <header>
          <span className="notification-detail__icon"><WorkspaceIcon name={view.icon} size={24} /></span>
          <div>
            <small>CHI TIẾT THÔNG BÁO</small>
            <h2 id="notification-detail-title">{notification.title}</h2>
          </div>
          <button aria-label="Đóng chi tiết thông báo" className="notification-detail__close" onClick={onClose} type="button">×</button>
        </header>
        <div className="notification-detail__body">
          <p>{notification.message}</p>
          <dl>
            <div><dt>Thời gian</dt><dd>{formatNotificationDateTime(notification.createdAt)}</dd></div>
            <div><dt>Trạng thái</dt><dd>{notification.read ? 'Đã đọc' : 'Chưa đọc'}</dd></div>
          </dl>
        </div>
        <footer>
          <button className="notification-detail__secondary" onClick={onClose} type="button">Đóng</button>
          {view.action && <button className="notification-detail__primary" onClick={() => onNavigate(view.target)} type="button">{view.action}</button>}
        </footer>
      </div>
    </dialog>
  )
}

function formatNotificationTime(value) {
  if (!value) return ''
  const date = new Date(value)
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (seconds < 60) return 'Vừa xong'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} phút trước`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} giờ trước`
  if (seconds < 604800) return `${Math.floor(seconds / 86400)} ngày trước`
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function formatNotificationDateTime(value) {
  if (!value) return 'Không xác định'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Không xác định'
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(date)
}
