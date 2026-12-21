import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ProfileShell } from './ProfilePages'
import { useNotifications } from '../components/NotificationProvider'
import { isAdminNotification } from '../services/notificationScope'
import PersonalLibraryLayout from '../components/PersonalLibraryLayout'
import { getMyDocuments } from '../services/documentApi'
import { downloadPublishedDocument } from '../services/libraryApi'
import { clearDownloadHistory, getDownloadHistory, removeDownloadEntry } from '../services/downloadHistory'
import { formatDocumentSize } from '../services/documentDisplay'
import '../styles/workspace.css'

const MY_DOCUMENT_PAGE_SIZE = 6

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

function LibraryIcon({ name, size = 16 }) {
  const paths = {
    upload: <><path d="M12 16V4" /><path d="m7 9 5-5 5 5" /><path d="M5 20h14" /></>,
    file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h4" /><path d="M9 13h6M9 17h6" /></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" />,
    grid: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    list: <><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></>,
    trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M9 7V4h6v3M6 7l1 14h10l1-14" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>,
  }
  return (
    <svg aria-hidden="true" fill="none" height={size} viewBox="0 0 24 24" width={size} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9">
      {paths[name]}
    </svg>
  )
}

export function MyDocumentsPage({ authenticated = false, currentUser, onLogout = () => {} }) {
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
  const [reloadNonce, setReloadNonce] = useState(0)

  const visibleDocuments = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('vi')
    return documents
      .filter((item) => filter === 'all' || item.status === filter)
      .filter((item) => !normalized || `${item.title} ${item.code} ${item.subject}`.toLocaleLowerCase('vi').includes(normalized))
      .sort((a, b) => sort === 'name'
        ? a.title.localeCompare(b.title, 'vi')
        : new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime())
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
  }, [page, reloadNonce])

  const statusCounts = pageData?.statusCounts || {}
  const totalPages = Math.max(1, Math.ceil((pageData?.totalElements || 0) / MY_DOCUMENT_PAGE_SIZE))
  const countFor = (status) => (status === 'all'
    ? pageData?.totalElements || 0
    : statusCounts[status.toUpperCase()] || 0)

  return (
    <PersonalLibraryLayout active="documents" authenticated={authenticated} currentUser={currentUser} onLogout={onLogout}>
      <section className="pl-toolbar" aria-label="Bộ lọc tài liệu của tôi">
        <div className="pl-pills" role="tablist" aria-label="Lọc trạng thái tài liệu">
          {[
            ['all', 'Tất cả'],
            ['approved', 'Đã duyệt'],
            ['pending', 'Chờ duyệt'],
            ['rejected', 'Bị từ chối'],
            ['hidden', 'Đã ẩn'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`pl-pill${filter === key ? ' is-active' : ''}`}
              onClick={() => { setFilter(key); setPage(0) }}
            >
              <span>{label}</span>
              <span className="pl-pill__count">{countFor(key)}</span>
            </button>
          ))}
        </div>

        <div className="pl-controls">
          <label className="pl-search">
            <LibraryIcon name="search" size={16} />
            <input
              aria-label="Tìm tài liệu đã tải"
              onChange={(event) => { setQuery(event.target.value); setPage(0) }}
              placeholder="Tìm tên tài liệu, mã môn…"
              type="search"
              value={query}
            />
          </label>
          <select
            aria-label="Sắp xếp tài liệu"
            className="pl-select"
            onChange={(event) => setSort(event.target.value)}
            value={sort}
          >
            <option value="newest">Mới nhất</option>
            <option value="name">Tên A–Z</option>
          </select>
          <div className="pl-view-toggle" role="group" aria-label="Kiểu hiển thị">
            <button
              type="button"
              aria-label="Hiển thị dạng lưới"
              aria-pressed={view === 'grid'}
              className={view === 'grid' ? 'is-active' : ''}
              onClick={() => setView('grid')}
            >
              <LibraryIcon name="grid" size={16} />
            </button>
            <button
              type="button"
              aria-label="Hiển thị dạng danh sách"
              aria-pressed={view === 'list'}
              className={view === 'list' ? 'is-active' : ''}
              onClick={() => setView('list')}
            >
              <LibraryIcon name="list" size={16} />
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="pl-alert" role="alert">
          <span>{error}</span>
          <button type="button" className="pl-btn" onClick={() => setReloadNonce((n) => n + 1)}>
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className="pl-empty" role="status">
          <strong>Đang tải tài liệu của bạn…</strong>
        </div>
      ) : visibleDocuments.length > 0 ? (
        <div className={`pl-doc-grid${view === 'list' ? ' pl-doc-grid--list' : ''}`}>
          {visibleDocuments.map((item) => (
            <article
              key={item.id}
              aria-label={`Mở chi tiết ${item.title}`}
              className="pl-doc-card"
              onClick={() => navigate(`/my-documents/${item.id}`)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  navigate(`/my-documents/${item.id}`)
                }
              }}
              role="link"
              tabIndex={0}
            >
              <div className="pl-doc-card__body">
                <header className="pl-doc-card__head">
                  <div className="pl-doc-card__tags">
                    <span className="pl-code-badge">{item.code}</span>
                    <span className="pl-type-badge">{item.type}</span>
                    <span className="pl-size-label">{item.pages}</span>
                  </div>
                  <span className={`pl-status pl-status--${item.status}`}>{item.statusLabel}</span>
                </header>
                <h2 style={{ marginTop: 12 }}>{item.title}</h2>
                <p className="pl-doc-card__meta">
                  <span>{item.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.updated}</span>
                </p>
                {item.status === 'rejected' && item.reason && (
                  <p className="pl-doc-card__reason">Lý do từ chối: {item.reason}</p>
                )}
              </div>

              <footer className="pl-doc-card__foot">
                {item.status === 'approved' && (
                  <div aria-label="Thống kê tài liệu" className="pl-metrics">
                    <span title="Lượt xem"><WorkspaceIcon name="eye" size={15} /> {item.viewCount || 0}</span>
                    <span title="Lượt tải"><LibraryIcon name="download" size={15} /> {item.downloadCount || 0}</span>
                    <span title="Đánh giá"><LibraryIcon name="star" size={15} /> {item.averageRating ? item.averageRating.toFixed(1) : '—'}</span>
                    <span title="Thảo luận"><WorkspaceIcon name="comment" size={15} /> {item.commentCount || 0}</span>
                  </div>
                )}
                <div className="pl-card-links">
                  <Link
                    className="pl-card-link pl-card-link--muted"
                    onClick={(event) => event.stopPropagation()}
                    to={`/my-documents/${item.id}/edit`}
                  >
                    Chỉnh sửa
                  </Link>
                  <Link
                    className="pl-card-link"
                    onClick={(event) => event.stopPropagation()}
                    to={`/my-documents/${item.id}`}
                  >
                    Xem chi tiết
                  </Link>
                </div>
              </footer>
            </article>
          ))}
        </div>
      ) : (
        <div className="pl-empty">
          <LibraryIcon name="file" size={28} />
          <strong>{query || filter !== 'all' ? 'Không tìm thấy tài liệu phù hợp' : 'Bạn chưa chia sẻ tài liệu nào'}</strong>
          <p>
            {query || filter !== 'all'
              ? 'Thử đổi từ khóa tìm kiếm hoặc chọn bộ lọc trạng thái khác.'
              : 'Chia sẻ giáo trình, đề thi hoặc ghi chú môn học để cộng đồng cùng ôn tập.'}
          </p>
          {query || filter !== 'all' ? (
            <button
              type="button"
              className="pl-btn"
              onClick={() => { setQuery(''); setFilter('all'); setPage(0) }}
            >
              Xóa bộ lọc
            </button>
          ) : (
            <Link className="pl-btn pl-btn--primary" to="/upload">
              <LibraryIcon name="upload" size={15} /> Đăng tải tài liệu đầu tiên
            </Link>
          )}
        </div>
      )}

      {(pageData?.totalElements || 0) > 0 && (
        <footer className="pl-pagination">
          <span>
            Hiển thị <strong>{page * MY_DOCUMENT_PAGE_SIZE + 1}–{Math.min((page + 1) * MY_DOCUMENT_PAGE_SIZE, pageData.totalElements)}</strong> / <strong>{pageData.totalElements}</strong> tài liệu
          </span>
          <nav aria-label="Phân trang">
            <button aria-label="Trang trước" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))} type="button">‹</button>
            {Array.from({ length: totalPages }, (_, index) => index).slice(0, 5).map((index) => (
              <button aria-current={page === index ? 'page' : undefined} key={index} onClick={() => setPage(index)} type="button">
                {index + 1}
              </button>
            ))}
            <button aria-label="Trang sau" disabled={page >= totalPages - 1} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))} type="button">›</button>
          </nav>
        </footer>
      )}
    </PersonalLibraryLayout>
  )
}

function normalizeMyDocument(item) {
  const statusMap = { APPROVED: 'approved', PENDING: 'pending', REJECTED: 'rejected', HIDDEN: 'hidden', ARCHIVED: 'hidden', DRAFT: 'unsubmitted' }
  const status = statusMap[item.status] || 'pending'
  return {
    ...item,
    code: item.code || item.subjectCode || '—',
    subject: item.subjectName || item.subjectCode || 'Chưa cập nhật',
    updated: status === 'approved'
      ? `Cập nhật: ${formatMyDocumentDate(item.updatedAt || item.createdAt)}`
      : status === 'rejected'
        ? `Từ chối: ${formatMyDocumentDate(item.updatedAt || item.createdAt)}`
        : status === 'hidden'
          ? `Đã ẩn: ${formatMyDocumentDate(item.updatedAt || item.createdAt)}`
          : status === 'unsubmitted'
            ? `Cập nhật: ${formatMyDocumentDate(item.updatedAt || item.createdAt)}`
            : `Gửi lúc: ${formatMyDocumentDate(item.createdAt)}`,
    pages: `${formatMyDocumentSize(item.fileSize)} ${item.fileType || ''}`.trim(),
    downloads: `${(item.downloadCount || 0).toLocaleString('vi-VN')} lượt tải`,
    averageRating: item.averageRating || 0,
    ratingCount: item.ratingCount || 0,
    commentCount: item.commentCount || 0,
    viewCount: item.viewCount || 0,
    status,
    statusLabel: status === 'approved'
      ? 'Đã duyệt'
      : status === 'rejected'
        ? 'Bị từ chối'
        : status === 'hidden'
          ? 'Đã ẩn'
          : status === 'unsubmitted'
            ? 'Cần gửi duyệt'
            : 'Chờ duyệt',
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

function formatDownloadTime(iso) {
  if (!iso) return 'Vừa tải'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Vừa tải'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

export function DownloadHistoryPage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [items, setItems] = useState(() => getDownloadHistory())
  const [downloadingId, setDownloadingId] = useState('')
  const [actionError, setActionError] = useState('')

  const visibleDownloads = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('vi')
    return items.filter((item) => {
      if (typeFilter !== 'ALL') {
        const type = String(item.fileType || '').toUpperCase()
        if (typeFilter === 'PDF' && type !== 'PDF') return false
        if (typeFilter === 'DOC' && !['DOC', 'DOCX'].includes(type)) return false
        if (typeFilter === 'PPT' && !['PPT', 'PPTX'].includes(type)) return false
        if (typeFilter === 'OTHER' && ['PDF', 'DOC', 'DOCX', 'PPT', 'PPTX'].includes(type)) return false
      }
      if (!normalized) return true
      return `${item.title} ${item.fileName} ${item.subjectCode} ${item.subjectName}`
        .toLocaleLowerCase('vi')
        .includes(normalized)
    })
  }, [items, query, typeFilter])

  const handleRedownload = async (item) => {
    if (downloadingId) return
    setDownloadingId(item.id)
    setActionError('')
    try {
      await downloadPublishedDocument(item.id, item.fileName, item)
      setItems(getDownloadHistory())
    } catch (err) {
      setActionError(err.message || 'Không thể tải lại tài liệu.')
    } finally {
      setDownloadingId('')
    }
  }

  return (
    <PersonalLibraryLayout active="downloads" authenticated={authenticated} currentUser={currentUser} onLogout={onLogout}>
      <section className="pl-toolbar" aria-label="Bộ lọc lịch sử tải xuống">
        <div className="pl-pills" role="tablist" aria-label="Lọc định dạng tệp">
          {[
            ['ALL', 'Tất cả'],
            ['PDF', 'PDF'],
            ['DOC', 'Word'],
            ['PPT', 'Slide'],
            ['OTHER', 'Khác'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={typeFilter === key}
              className={`pl-pill${typeFilter === key ? ' is-active' : ''}`}
              onClick={() => setTypeFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="pl-controls">
          <label className="pl-search">
            <LibraryIcon name="search" size={16} />
            <input
              aria-label="Tìm trong lịch sử tải xuống"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm tài liệu đã tải…"
              type="search"
              value={query}
            />
          </label>
          {items.length > 0 && (
            <button
              type="button"
              className="pl-btn pl-btn--danger-ghost"
              onClick={() => setItems(clearDownloadHistory())}
            >
              <LibraryIcon name="trash" size={15} /> Xóa lịch sử
            </button>
          )}
        </div>
      </section>

      {actionError && (
        <div className="pl-alert" role="alert">
          <span>{actionError}</span>
        </div>
      )}

      {visibleDownloads.length > 0 ? (
        <>
          <p className="pl-count-note">Hiển thị {visibleDownloads.length} tài liệu đã tải gần đây</p>
          <div className="pl-dl-list">
            {visibleDownloads.map((item) => {
              const meta = [
                item.subjectCode,
                item.subjectName,
                item.fileSize != null ? formatDocumentSize(item.fileSize) : '',
                `Tải lúc ${formatDownloadTime(item.downloadedAt)}`,
              ].filter(Boolean).join(' · ')
              return (
                <article className="pl-dl-row" key={item.id}>
                  <div className="pl-dl-row__main">
                    <span className="pl-dl-row__badge">{item.fileType || 'FILE'}</span>
                    <div className="pl-dl-row__info">
                      <Link to={`/documents/${item.id}`}>{item.title || item.fileName}</Link>
                      <p>{meta}</p>
                    </div>
                  </div>
                  <div className="pl-dl-row__actions">
                    <Link className="pl-btn" to={`/documents/${item.id}`}>
                      <WorkspaceIcon name="eye" size={15} /> Xem chi tiết
                    </Link>
                    <button
                      type="button"
                      className="pl-btn pl-btn--primary"
                      disabled={downloadingId === item.id}
                      onClick={() => handleRedownload(item)}
                    >
                      <LibraryIcon name="download" size={15} />
                      <span>{downloadingId === item.id ? 'Đang tải…' : 'Tải lại'}</span>
                    </button>
                    <button
                      type="button"
                      className="pl-btn pl-btn--danger-ghost"
                      aria-label={`Xóa ${item.title || item.fileName} khỏi lịch sử`}
                      onClick={() => setItems(removeDownloadEntry(item.id))}
                    >
                      <LibraryIcon name="trash" size={15} />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      ) : (
        <div className="pl-empty">
          <LibraryIcon name="download" size={28} />
          <strong>
            {items.length > 0 ? 'Không tìm thấy tài liệu phù hợp' : 'Chưa có lịch sử tải xuống trên trình duyệt này'}
          </strong>
          <p>
            {items.length > 0
              ? 'Thử đổi từ khóa hoặc chọn bộ lọc định dạng khác.'
              : 'Khi bạn tải tài liệu từ kho học liệu hoặc mục yêu thích, lịch sử tải sẽ tự động hiển thị tại đây.'}
          </p>
          {items.length > 0 ? (
            <button type="button" className="pl-btn" onClick={() => { setQuery(''); setTypeFilter('ALL') }}>
              Xóa bộ lọc
            </button>
          ) : (
            <Link className="pl-btn pl-btn--primary" to="/explore">
              Khám phá tài liệu
            </Link>
          )}
        </div>
      )}
    </PersonalLibraryLayout>
  )
}

export function NotificationsPage({ authenticated = false, currentUser, onLogout = () => {}, admin = false }) {
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [selectedNotificationId, setSelectedNotificationId] = useState(null)
  const {
    notifications: allNotifications, loading, error,
    loadNotifications, markRead,
  } = useNotifications()

  useEffect(() => {
    loadNotifications()
  }, [loadNotifications])

  const notifications = useMemo(() => allNotifications.filter((item) => isAdminNotification(item) === admin), [allNotifications, admin])
  const unreadCount = notifications.filter((item) => !item.read).length
  const [actionError, setActionError] = useState('')
  const [marking, setMarking] = useState(false)
  const markAllRead = async () => {
    setMarking(true)
    setActionError('')
    try { await Promise.all(notifications.filter((item) => !item.read).map((item) => markRead(item.id))) }
    catch (error) { setActionError(error.message || 'Không thể đánh dấu thông báo.') }
    finally { setMarking(false) }
  }
  const Shell = admin ? 'div' : ProfileShell

  const visibleNotifications = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('vi')
    return notifications.filter((notification) => {
      const matchesFilter = filter === 'unread'
        ? !notification.read
        : filter === 'read'
          ? notification.read
          : true
      if (!matchesFilter) return false
      if (!normalizedQuery) return true
      return [notification.title, notification.message, notification.type]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase('vi').includes(normalizedQuery))
    })
  }, [filter, notifications, query])

  const selectedNotification = notifications.find(
    (notification) => notification.id === selectedNotificationId,
  ) || null

  const display = (notification) => {
    const pending = ['DOCUMENT_PENDING_REVIEW', 'POST_PENDING_REVIEW'].includes(notification.type)
    const rejected = [
      'DOCUMENT_REJECTED',
      'DOCUMENT_REJECTED_VIRUS',
      'DOCUMENT_HIDDEN',
      'POST_REJECTED',
      'POST_HIDDEN',
      'QUIZ_HIDDEN',
      'COMMENT_HIDDEN',
      'REPORT_CREATED',
    ].includes(notification.type)
    return {
      type: pending ? 'update' : rejected ? 'warning' : 'approved',
    }
  }

  const openDetail = (notification) => {
    setSelectedNotificationId(notification.id)
    if (!notification.read) markRead(notification.id).catch((error) => setActionError(error.message || 'Không thể đánh dấu thông báo.'))
  }

  return (
    <Shell {...(admin ? { className: "admin-notifications" } : { activeSidebar: "notifications", authenticated, currentUser, onLogout })}>
      <div className="notifications-heading">
        <div>{!admin && <h1>Thông báo</h1>}{unreadCount > 0 && <span>{unreadCount} chưa đọc</span>}</div>
        <button disabled={unreadCount === 0 || marking} onClick={() => markAllRead()} type="button">Đánh dấu tất cả là đã đọc</button>
      </div>

      {actionError && <p role="alert">{actionError}</p>}
      <div className="notification-toolbar">
        <label className="notification-search">
          <WorkspaceIcon name="search" size={23} />
          <span className="sr-only">Tìm kiếm thông báo</span>
          <input
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm kiếm thông báo"
            type="search"
            value={query}
          />
        </label>
        <div className="notification-tabs" role="tablist" aria-label="Bộ lọc thông báo">
          <button aria-selected={filter === 'all'} className={filter === 'all' ? 'notification-tabs__active' : ''} onClick={() => setFilter('all')} role="tab" type="button">Tất cả ({notifications.length})</button>
          <button aria-selected={filter === 'unread'} className={filter === 'unread' ? 'notification-tabs__active' : ''} onClick={() => setFilter('unread')} role="tab" type="button">Chưa đọc ({unreadCount})</button>
          <button aria-selected={filter === 'read'} className={filter === 'read' ? 'notification-tabs__active' : ''} onClick={() => setFilter('read')} role="tab" type="button">Đã đọc ({notifications.length - unreadCount})</button>
        </div>
      </div>

      <section className="notification-table-shell" aria-live="polite">
        {loading && notifications.length === 0 && <div className="notification-empty">Đang tải thông báo…</div>}
        {!loading && error && <div className="notification-empty" role="alert">{error}</div>}
        {visibleNotifications.length > 0 && (
          <div className="notification-table-wrap">
            <table className="notification-table">
              <caption className="sr-only">Danh sách thông báo</caption>
              <thead>
                <tr><th scope="col">Tiêu đề</th><th scope="col">Người gửi</th><th scope="col">Thời gian gửi</th></tr>
              </thead>
              <tbody>
                {visibleNotifications.map((notification) => (
                  <tr
                    aria-label={`Xem chi tiết: ${notification.title}`}
                    className={!notification.read ? 'notification-table__row--unread' : ''}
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
                    <td><span className="notification-table__title">{notification.title}{!notification.read && <i aria-label="Chưa đọc" />}</span></td>
                    <td>Hệ thống EduShare</td>
                    <td><time dateTime={notification.createdAt}>{formatNotificationTableDate(notification.createdAt)}</time></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !error && visibleNotifications.length === 0 && <div className="notification-empty">Không có thông báo trong mục này.</div>}
      </section>
      {selectedNotification && (
        <NotificationDetailModal
          notification={selectedNotification}
          onClose={() => setSelectedNotificationId(null)}
          view={display(selectedNotification)}
          admin={admin}
        />
      )}
    </Shell>
  )
}

function NotificationDetailModal({ notification, view, onClose, admin }) {
  const dialogRef = useRef(null)
  const adminAction = (() => {
    if (!admin) return null
    const id = notification.targetId || notification.documentId || notification.postId
    if (!id) return null
    if (notification.type === 'POST_PENDING_REVIEW' || notification.targetType === 'POST') {
      return { to: `/admin/posts/${id}`, label: 'Xem bài viết cần duyệt →' }
    }
    if (notification.type === 'REPORT_CREATED' || notification.targetType === 'REPORT') {
      return { to: `/admin/reports/${id}`, label: 'Xem báo cáo vi phạm →' }
    }
    if (notification.type === 'DOCUMENT_PENDING_REVIEW' || notification.targetType === 'DOCUMENT' || notification.documentId) {
      return { to: `/admin/documents/${id}`, label: 'Xem tài liệu cần duyệt →' }
    }
    return null
  })()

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
          <div>
            <h2 id="notification-detail-title">{notification.title}</h2>
          </div>
          <button aria-label="Đóng chi tiết thông báo" className="notification-detail__close" onClick={onClose} type="button">×</button>
        </header>
        <div className="notification-detail__body">
          <p>{notification.message}</p>
          {adminAction && <Link to={adminAction.to} onClick={onClose}>{adminAction.label}</Link>}
        </div>
      </div>
    </dialog>
  )
}

function formatNotificationTableDate(value) {
  if (!value) return 'Không xác định'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Không xác định'
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
