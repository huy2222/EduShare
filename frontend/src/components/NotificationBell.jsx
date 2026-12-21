import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { isAdminNotification } from '../services/notificationScope'
import { useNotifications } from './NotificationProvider'
import { formatRelativeChatTime } from '../services/chatFormat'
import { resolveNotificationLink } from '../services/notificationApi'

function getNotificationCategory(notification) {
  const type = String(notification?.type || '')
  if (type.startsWith('FRIEND_')) return 'friend'
  if (type.includes('REJECTED') || type.includes('HIDDEN')) return 'warning'
  if (type.includes('APPROVED') || type.includes('PUBLISHED') || type.includes('RESTORED')) return 'approved'
  if (type.includes('COMMENT') || type.includes('POST') || type.includes('LIKE')) return 'post'
  if (type.includes('PENDING') || type.includes('REPORT')) return 'pending'
  return 'general'
}

function NotificationCategoryIcon({ category }) {
  if (category === 'friend') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="8.5" cy="7" r="4" />
        <line x1="20" y1="8" x2="20" y2="14" />
        <line x1="23" y1="11" x2="17" y2="11" />
      </svg>
    )
  }
  if (category === 'post') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    )
  }
  if (category === 'approved') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    )
  }
  if (category === 'warning') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    )
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </svg>
  )
}

export default function NotificationBell({ className = 'home-notification' }) {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    notifications: allNotifications,
    loading,
    error,
    loadNotifications,
    markRead,
  } = useNotifications()

  const notifications = useMemo(() => allNotifications.filter((item) => !isAdminNotification(item)), [allNotifications])
  const unreadCount = notifications.filter((item) => !item.read).length
  const markAllRead = () => Promise.all(notifications.filter((item) => !item.read).map((item) => markRead(item.id)))

  useEffect(() => { loadNotifications() }, [loadNotifications])

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('all')
  const [expandedId, setExpandedId] = useState(null)
  const containerRef = useRef(null)

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!open) return undefined
    loadNotifications({ force: true })
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    const handleKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open, loadNotifications])

  const visibleNotifications = useMemo(() => {
    if (tab === 'unread') {
      return notifications.filter((item) => !item.read)
    }
    return notifications
  }, [notifications, tab])

  const handleOpenNotification = (notification) => {
    if (!notification.read) {
      markRead(notification.id).catch(() => {})
    }
    const target = resolveNotificationLink(notification)
    if (target?.to) {
      setOpen(false)
      navigate(target.to)
      return
    }
    setExpandedId((prev) => (prev === notification.id ? null : notification.id))
  }

  return (
    <div ref={containerRef} className="chat-header-menu">
      <button
        type="button"
        className={`${className}${open ? ' is-open' : ''}`}
        aria-label={`Thông báo${unreadCount ? `, ${unreadCount} chưa đọc` : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg aria-hidden="true" fill="none" height="19" viewBox="0 0 24 24" width="19" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        {unreadCount > 0 && <span className="notification-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>

      {open && (
        <div className="notif-popover" role="dialog" aria-label="Thông báo">
          <div className="chat-popover__header">
            <h2>Thông báo</h2>
            <button
              type="button"
              className="chat-icon-circle-btn"
              title="Đánh dấu tất cả là đã đọc"
              aria-label="Đánh dấu tất cả là đã đọc"
              disabled={unreadCount === 0}
              onClick={() => markAllRead().catch(() => {})}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="m2 12 4 4L14 8" />
                <path d="m10 12 4 4 8-8" />
              </svg>
            </button>
          </div>

          <div className="chat-popover__tabs" role="tablist" aria-label="Lọc thông báo">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'all'}
              className={`chat-pill-tab${tab === 'all' ? ' is-active' : ''}`}
              onClick={() => setTab('all')}
            >
              Tất cả
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'unread'}
              className={`chat-pill-tab${tab === 'unread' ? ' is-active' : ''}`}
              onClick={() => setTab('unread')}
            >
              Chưa đọc
            </button>
          </div>

          <div className="notif-popover__subrow">
            <span>Mới</span>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notif-popover__see-all"
                onClick={() => markAllRead().catch(() => {})}
              >
                Đánh dấu đã đọc
              </button>
            )}
          </div>

          <div className="notif-popover__list">
            {loading && visibleNotifications.length === 0 ? (
              <div className="chat-empty-small">Đang tải thông báo...</div>
            ) : error ? (
              <div className="chat-empty-small">{error}</div>
            ) : visibleNotifications.length === 0 ? (
              <div className="chat-empty-small">
                {tab === 'unread' ? 'Bạn đã đọc hết thông báo.' : 'Chưa có thông báo nào.'}
              </div>
            ) : (
              visibleNotifications.map((notification) => {
                const category = getNotificationCategory(notification)
                const timeText = formatRelativeChatTime(notification.createdAt)
                const isExpanded = expandedId === notification.id
                return (
                  <button
                    key={notification.id}
                    type="button"
                    className={`notif-row${!notification.read ? ' is-unread' : ''}`}
                    onClick={() => handleOpenNotification(notification)}
                  >
                    <span className={`notif-row__avatar is-${category}`} aria-hidden="true">
                      <NotificationCategoryIcon category={category} />
                    </span>
                    <div className="notif-row__body">
                      <div className={`notif-row__text${isExpanded ? ' is-expanded' : ''}`}>
                        <strong>{notification.title}</strong>
                        {notification.message && <span>: {notification.message}</span>}
                      </div>
                      {timeText && <div className="notif-row__time">{timeText}</div>}
                    </div>
                    {!notification.read && <span className="chat-unread-dot" aria-label="Chưa đọc" />}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
