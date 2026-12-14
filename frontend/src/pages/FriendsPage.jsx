import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import PortalFooter from '../components/PortalFooter'
import UserAvatar from '../components/UserAvatar'
import FriendActionButtons from '../components/FriendActionButtons'
import Toast, { useToast } from '../components/Toast'
import { getAcademicCatalog } from '../services/academicApi'
import { useChat } from '../components/ChatProvider'
import { openConversation } from '../services/chatApi'
import {
  getBlockedUsers,
  getFriendSuggestions,
  getFriendSummary,
  getFriends,
  getIncomingFriendRequests,
  getOutgoingFriendRequests,
  searchSocialUsers,
} from '../services/socialApi'
import '../styles/social.css'

const TABS = [
  { key: 'friends', label: 'Bạn bè' },
  { key: 'incoming', label: 'Lời mời đến' },
  { key: 'outgoing', label: 'Đã gửi' },
  { key: 'discover', label: 'Tìm bạn bè' },
  { key: 'blocked', label: 'Đã chặn' },
]

function UserCard({ user, authenticated, onStatusChange, onNotify, onMessage }) {
  const academicMeta = [user.facultyName, user.majorName, user.cohort].filter(Boolean).join(' · ')
  return (
    <article className="social-user-card">
      <Link className="social-user-card__identity" to={`/users/${user.userId}`}>
        <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="lg" />
        <div className="social-user-card__info">
          <strong>{user.fullName}</strong>
          <small>{academicMeta || 'Thành viên EduShare'}</small>
          {user.mutualFriendsCount > 0 && (
            <span className="social-user-card__mutual">{user.mutualFriendsCount} bạn chung</span>
          )}
        </div>
      </Link>
      <div className="social-user-card__footer">
        <FriendActionButtons
          userId={user.userId}
          relationshipStatus={user.relationshipStatus}
          authenticated={authenticated}
          onStatusChange={(nextStatus) => onStatusChange?.(user.userId, nextStatus)}
          onNotify={onNotify}
        />
        {authenticated && user.relationshipStatus === 'FRIENDS' && onMessage && (
          <button
            type="button"
            className="social-btn social-btn--secondary social-btn--sm"
            onClick={() => onMessage(user.userId)}
          >
            Nhắn tin
          </button>
        )}
      </div>
    </article>
  )
}

export default function FriendsPage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = TABS.some((t) => t.key === searchParams.get('tab')) ? searchParams.get('tab') : 'friends'
  const [activeTab, setActiveTab] = useState(initialTab)
  const [summary, setSummary] = useState({
    friendCount: 0,
    incomingRequestCount: 0,
    outgoingRequestCount: 0,
    blockedCount: 0,
  })
  const [items, setItems] = useState([])
  const [suggestions, setSuggestions] = useState([])
  const [page, setPage] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [faculties, setFaculties] = useState([])
  const [facultyId, setFacultyId] = useState('')
  const [majorId, setMajorId] = useState('')
  const { toast, notify, dismiss } = useToast()
  const { hasChatDock, openChatWindow } = useChat()

  useEffect(() => {
    const paramTab = searchParams.get('tab')
    if (paramTab && TABS.some((t) => t.key === paramTab) && paramTab !== activeTab) {
      setActiveTab(paramTab)
      setPage(0)
    }
  }, [searchParams, activeTab])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim())
      setPage(0)
    }, 220)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    getAcademicCatalog()
      .then((res) => setFaculties(res.result || []))
      .catch(() => {})
  }, [])

  const availableMajors = useMemo(
    () => faculties.find((f) => String(f.id) === facultyId)?.majors || [],
    [faculties, facultyId],
  )

  const loadSummary = useCallback(() => {
    getFriendSummary()
      .then((res) => {
        if (res.result) setSummary(res.result)
      })
      .catch(() => {})
  }, [])

  const loadTabContent = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (activeTab === 'friends') {
        const res = await getFriends({ query: debouncedQuery, page, size: 18 })
        setItems(res.result?.items || [])
        setTotalElements(res.result?.totalElements ?? 0)
        setHasNext(Boolean(res.result?.hasNext))
      } else if (activeTab === 'incoming') {
        const res = await getIncomingFriendRequests({ page, size: 18 })
        setItems(res.result?.items || [])
        setTotalElements(res.result?.totalElements ?? 0)
        setHasNext(Boolean(res.result?.hasNext))
      } else if (activeTab === 'outgoing') {
        const res = await getOutgoingFriendRequests({ page, size: 18 })
        setItems(res.result?.items || [])
        setTotalElements(res.result?.totalElements ?? 0)
        setHasNext(Boolean(res.result?.hasNext))
      } else if (activeTab === 'blocked') {
        const res = await getBlockedUsers({ page, size: 18 })
        setItems(res.result?.items || [])
        setTotalElements(res.result?.totalElements ?? 0)
        setHasNext(Boolean(res.result?.hasNext))
      } else {
        const [searchRes, suggRes] = await Promise.all([
          searchSocialUsers({ query: debouncedQuery, facultyId, majorId, page, size: 18 }),
          !debouncedQuery && !facultyId && !majorId && page === 0
            ? getFriendSuggestions(8).catch(() => ({ result: [] }))
            : Promise.resolve({ result: [] }),
        ])
        setItems(searchRes.result?.items || [])
        setTotalElements(searchRes.result?.totalElements ?? 0)
        setHasNext(Boolean(searchRes.result?.hasNext))
        setSuggestions(suggRes.result || [])
      }
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách.')
    } finally {
      setLoading(false)
    }
  }, [activeTab, debouncedQuery, facultyId, majorId, page])

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  useEffect(() => {
    loadTabContent()
  }, [loadTabContent])

  const selectTab = (key) => {
    setActiveTab(key)
    setPage(0)
    setSearchParams(key === 'friends' ? {} : { tab: key })
  }

  const handleStatusChange = (userId, nextStatus) => {
    loadSummary()
    if (activeTab === 'friends' && nextStatus !== 'FRIENDS') {
      setItems((prev) => prev.filter((item) => item.userId !== userId))
      return
    }
    if (activeTab === 'incoming' && nextStatus !== 'PENDING_RECEIVED') {
      setItems((prev) => prev.filter((item) => item.userId !== userId))
      return
    }
    if (activeTab === 'outgoing' && nextStatus !== 'PENDING_SENT') {
      setItems((prev) => prev.filter((item) => item.userId !== userId))
      return
    }
    if (activeTab === 'blocked' && nextStatus !== 'BLOCKED_BY_ME') {
      setItems((prev) => prev.filter((item) => item.userId !== userId))
      return
    }
    setItems((prev) =>
      prev.map((item) => (item.userId === userId ? { ...item, relationshipStatus: nextStatus } : item)),
    )
    setSuggestions((prev) =>
      prev.map((item) => (item.userId === userId ? { ...item, relationshipStatus: nextStatus } : item)),
    )
  }

  const handleMessageFriend = async (userId) => {
    try {
      const response = await openConversation(userId)
      const conv = response?.result
      if (conv && hasChatDock && typeof window !== 'undefined' && window.innerWidth > 820) {
        openChatWindow(conv)
      } else {
        navigate(conv?.id ? `/messages?c=${encodeURIComponent(conv.id)}` : '/messages')
      }
    } catch (err) {
      notify(err.message || 'Không thể mở cuộc trò chuyện.', true)
    }
  }

  const countForTab = (key) => {
    if (key === 'friends') return summary.friendCount
    if (key === 'incoming') return summary.incomingRequestCount
    if (key === 'outgoing') return summary.outgoingRequestCount
    if (key === 'blocked') return summary.blockedCount
    return null
  }

  return (
    <div className="social-page">
      <HomeHeader
        activePage="friends"
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
      />

      <main id="main-content" className="social-container">
        <header className="social-hero">
          <div>
            <h1>Bạn bè &amp; Kết nối</h1>
            <p>Tìm kiếm sinh viên cùng khoa, quản lý lời mời kết bạn và kết nối học tập trên EduShare.</p>
          </div>
          <button
            type="button"
            className="social-btn social-btn--primary"
            onClick={() => selectTab('discover')}
          >
            Tìm bạn mới
          </button>
        </header>

        <nav className="social-tabs" role="tablist" aria-label="Danh mục bạn bè">
          {TABS.map((tab) => {
            const count = countForTab(tab.key)
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                className={activeTab === tab.key ? 'is-active' : ''}
                onClick={() => selectTab(tab.key)}
              >
                <span>{tab.label}</span>
                {count !== null && <b className="tabular-nums">{count}</b>}
              </button>
            )
          })}
        </nav>

        {(activeTab === 'friends' || activeTab === 'discover') && (
          <section className="social-filter-bar" aria-label="Tìm kiếm và lọc bạn bè">
            <label className="social-search">
              <span className="sr-only">Tìm kiếm theo tên hoặc email</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={activeTab === 'friends' ? 'Tìm trong danh sách bạn bè…' : 'Tìm sinh viên theo tên hoặc email…'}
              />
            </label>

            {activeTab === 'discover' && (
              <>
                <select
                  aria-label="Lọc theo khoa"
                  value={facultyId}
                  onChange={(event) => {
                    setFacultyId(event.target.value)
                    setMajorId('')
                    setPage(0)
                  }}
                >
                  <option value="">Tất cả các Khoa</option>
                  {faculties.map((faculty) => (
                    <option key={faculty.id} value={faculty.id}>{faculty.name}</option>
                  ))}
                </select>
                <select
                  aria-label="Lọc theo chuyên ngành"
                  disabled={!facultyId}
                  value={majorId}
                  onChange={(event) => {
                    setMajorId(event.target.value)
                    setPage(0)
                  }}
                >
                  <option value="">Tất cả chuyên ngành</option>
                  {availableMajors.map((major) => (
                    <option key={major.id} value={major.id}>{major.name}</option>
                  ))}
                </select>
              </>
            )}
          </section>
        )}

        {activeTab === 'discover' && suggestions.length > 0 && !debouncedQuery && !facultyId && !majorId && (
          <section className="social-section" aria-labelledby="friend-suggestions-heading">
            <header className="social-section__head">
              <h2 id="friend-suggestions-heading">Gợi ý kết bạn</h2>
              <span>Dựa trên bạn chung và cùng chuyên ngành</span>
            </header>
            <div className="social-user-grid">
              {suggestions.map((user) => (
                <UserCard
                  key={user.userId}
                  user={user}
                  authenticated={authenticated}
                  onStatusChange={handleStatusChange}
                  onNotify={(msg, isErr) => notify(msg, isErr)}
                  onMessage={handleMessageFriend}
                />
              ))}
            </div>
          </section>
        )}

        <section className="social-section" aria-live="polite">
          {activeTab === 'discover' && (
            <header className="social-section__head">
              <h2>Tất cả sinh viên</h2>
              <span className="tabular-nums">{totalElements} kết quả</span>
            </header>
          )}

          {loading ? (
            <div className="social-empty" role="status">Đang tải danh sách…</div>
          ) : error ? (
            <div className="social-empty social-empty--error" role="alert">
              <p>{error}</p>
              <button type="button" className="social-btn social-btn--secondary" onClick={loadTabContent}>
                Thử lại
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="social-empty">
              <strong>
                {activeTab === 'friends' && 'Bạn chưa có kết bạn nào'}
                {activeTab === 'incoming' && 'Không có lời mời kết bạn nào'}
                {activeTab === 'outgoing' && 'Chưa gửi lời mời kết bạn nào'}
                {activeTab === 'discover' && 'Không tìm thấy sinh viên phù hợp'}
                {activeTab === 'blocked' && 'Danh sách chặn đang trống'}
              </strong>
              <span>
                {activeTab === 'friends'
                  ? 'Hãy chuyển sang mục Tìm bạn bè để kết nối với các bạn cùng khoa hoặc môn học.'
                  : 'Các cập nhật mới nhất sẽ xuất hiện tại đây.'}
              </span>
            </div>
          ) : (
            <div className="social-user-grid">
              {items.map((user) => (
                <UserCard
                  key={user.userId}
                  user={user}
                  authenticated={authenticated}
                  onStatusChange={handleStatusChange}
                  onNotify={(msg, isErr) => notify(msg, isErr)}
                  onMessage={handleMessageFriend}
                />
              ))}
            </div>
          )}

          {(page > 0 || hasNext) && (
            <div className="social-pagination">
              <button
                type="button"
                className="social-btn social-btn--secondary"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Trang trước
              </button>
              <span>Trang {page + 1}</span>
              <button
                type="button"
                className="social-btn social-btn--secondary"
                disabled={!hasNext}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </button>
            </div>
          )}
        </section>
      </main>

      <PortalFooter authenticated={authenticated} />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  )
}
