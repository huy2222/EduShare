import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useChat } from './ChatProvider'
import { getConversations } from '../services/chatApi'
import { formatRelativeChatTime, getInitials } from '../services/chatFormat'

function AvatarCircle({ name, avatarUrl }) {
  return (
    <span className="chat-avatar chat-avatar--lg">
      {avatarUrl ? <img src={avatarUrl} alt={name} /> : getInitials(name)}
    </span>
  )
}

export default function ChatHeaderButton({ className = 'home-notification', currentUser = null }) {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    totalUnread,
    pendingRequestCount,
    openChatWindow,
    openComposeWindow,
    subscribeChatEvent,
  } = useChat()

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('all')
  const [searchText, setSearchText] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchText.trim()), 180)
    return () => window.clearTimeout(timer)
  }, [searchText])

  const loadList = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const box = tab === 'requests' ? 'requests' : 'inbox'
      const res = await getConversations({ box, query: debouncedQuery, page: 0, size: 25 })
      setItems(res?.result?.items || [])
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [open, tab, debouncedQuery])

  useEffect(() => {
    loadList()
  }, [loadList])

  useEffect(() => {
    if (!open) return undefined
    return subscribeChatEvent(() => {
      loadList()
    })
  }, [open, subscribeChatEvent, loadList])

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!open) return undefined
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const visibleItems = useMemo(() => {
    if (tab === 'unread') {
      return items.filter((item) => item.unreadCount > 0)
    }
    return items
  }, [items, tab])

  const handleToggle = () => {
    if (location.pathname.startsWith('/messages')) {
      setOpen(false)
      return
    }
    setOpen((prev) => !prev)
  }

  const handleSelectConversation = (conv) => {
    setOpen(false)
    if (typeof window !== 'undefined' && window.innerWidth <= 820) {
      navigate(`/messages?c=${encodeURIComponent(conv.id)}`)
      return
    }
    openChatWindow(conv)
  }

  const handleComposeClick = () => {
    setOpen(false)
    if (typeof window !== 'undefined' && window.innerWidth <= 820) {
      navigate('/messages?new=1')
      return
    }
    openComposeWindow()
  }

  return (
    <div ref={containerRef} className="chat-header-menu">
      <button
        type="button"
        className={`${className}${open ? ' is-open' : ''}`}
        aria-label={`Tin nhắn${totalUnread ? `, ${totalUnread} chưa đọc` : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={handleToggle}
      >
        <svg aria-hidden="true" fill="none" height="19" viewBox="0 0 24 24" width="19" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
          <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" />
        </svg>
        {totalUnread > 0 && <span className="notification-badge">{totalUnread > 99 ? '99+' : totalUnread}</span>}
      </button>

      {open && (
        <div className="chat-popover" role="dialog" aria-label="Đoạn chat">
          <div className="chat-popover__header">
            <h2>Đoạn chat</h2>
            <div className="chat-popover__header-actions">
              <Link
                to="/messages"
                className="chat-icon-circle-btn"
                title="Mở toàn màn hình"
                aria-label="Mở toàn màn hình"
                onClick={() => setOpen(false)}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              </Link>
              <button
                type="button"
                className="chat-icon-circle-btn"
                title="Tin nhắn mới"
                aria-label="Tin nhắn mới"
                onClick={handleComposeClick}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              </button>
            </div>
          </div>

          <div className="chat-popover__search">
            <div className="chat-pill-search">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="search"
                className="chat-pill-search__input"
                placeholder="Tìm kiếm đoạn chat"
                aria-label="Tìm kiếm đoạn chat"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>
          </div>

          <div className="chat-popover__tabs" role="tablist" aria-label="Lọc đoạn chat">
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
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'requests'}
              className={`chat-pill-tab${tab === 'requests' ? ' is-active' : ''}`}
              onClick={() => setTab('requests')}
            >
              <span>Tin nhắn chờ</span>
              {pendingRequestCount > 0 && <span className="chat-tab__badge">{pendingRequestCount}</span>}
            </button>
          </div>

          <div className="chat-popover__list">
            {loading && visibleItems.length === 0 ? (
              <div className="chat-empty-small">Đang tải đoạn chat...</div>
            ) : visibleItems.length === 0 ? (
              <div className="chat-empty-small">
                {tab === 'requests'
                  ? 'Không có tin nhắn chờ nào.'
                  : tab === 'unread'
                    ? 'Bạn đã đọc tất cả tin nhắn.'
                    : 'Chưa có đoạn chat nào.'}
              </div>
            ) : (
              visibleItems.map((conv) => {
                const isOwnLast = currentUser?.id && conv.lastMessageSenderId === currentUser.id
                const previewText = conv.lastMessagePreview
                  ? `${isOwnLast ? 'Bạn: ' : ''}${conv.lastMessagePreview}`
                  : 'Bắt đầu đoạn chat'
                const timeText = formatRelativeChatTime(conv.lastMessageAt)
                return (
                  <button
                    key={conv.id}
                    type="button"
                    className={`chat-fb-row${conv.unreadCount > 0 ? ' has-unread' : ''}`}
                    onClick={() => handleSelectConversation(conv)}
                  >
                    <AvatarCircle name={conv.peer.fullName} avatarUrl={conv.peer.avatarUrl} />
                    <div className="chat-fb-row__body">
                      <div className="chat-fb-row__name">{conv.peer.fullName}</div>
                      <div className="chat-fb-row__sub">
                        <span className="chat-fb-row__preview">{previewText}</span>
                        {timeText && <span className="chat-fb-row__time"> · {timeText}</span>}
                      </div>
                    </div>
                    {conv.unreadCount > 0 && <span className="chat-unread-dot" aria-label={`${conv.unreadCount} tin chưa đọc`} />}
                  </button>
                )
              })
            )}
          </div>

          <Link
            to="/messages"
            className="chat-popover__footer"
            onClick={() => setOpen(false)}
          >
            Xem tất cả trong Tin nhắn
          </Link>
        </div>
      )}
    </div>
  )
}
