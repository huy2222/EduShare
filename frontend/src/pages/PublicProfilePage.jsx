import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import PortalFooter from '../components/PortalFooter'
import UserAvatar from '../components/UserAvatar'
import FriendActionButtons from '../components/FriendActionButtons'
import PostCard from '../components/PostCard'
import PostComposerModal, { FeedComposerBox, submitFeedPost } from '../components/PostComposerModal'
import QuizCard from '../components/QuizCard'
import ReportModal from '../components/ReportModal'
import Toast, { useToast } from '../components/Toast'
import { formatDocumentDate, formatDocumentSize } from '../services/documentDisplay'
import { deleteMyCover, getMyProfile, uploadMyAvatar, uploadMyCover } from '../services/profileApi'
import { useChat } from '../components/ChatProvider'
import { openConversation } from '../services/chatApi'
import {
  getPublicUserProfile,
  getUserPublicDocuments,
  getUserPublicFriends,
  getUserPublicPosts,
  getUserPublicQuizzes,
} from '../services/socialApi'
import '../styles/public-profile.css'
import '../styles/feed.css'
import '../styles/quiz.css'
import '../styles/social.css'

function Icon({ name, size = 16 }) {
  const paths = {
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    phone: <path d="M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z" />,
    calendar: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    building: <><path d="M3 21h18M5 21V7l7-4 7 4v14" /><path d="M9 10h1M14 10h1M9 14h1M14 14h1" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    camera: <><path d="M14.5 4 16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l1.5-3Z" /><circle cx="12" cy="13" r="3" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    graduation: <><path d="m2 8 10-5 10 5-10 5Z" /><path d="M6 10v5c3 3 9 3 12 0v-5" /></>,
  }
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  )
}

const PROFILE_TABS = [
  { key: 'posts', label: 'Bài viết' },
  { key: 'about', label: 'Giới thiệu' },
  { key: 'friends', label: 'Bạn bè' },
  { key: 'documents', label: 'Tài liệu' },
  { key: 'quizzes', label: 'Quiz' },
]

function normalizeSelfProfile(me, fallbackUserId) {
  return {
    userId: me.userId || fallbackUserId || '',
    fullName: me.fullName || 'Sinh viên EduShare',
    email: me.email || '',
    phone: me.phone || '',
    bio: me.bio || '',
    cohort: me.cohort || '',
    avatarUrl: me.avatarUrl || '',
    coverUrl: me.coverUrl || '',
    facultyName: me.facultyName || '',
    majorName: me.majorName || '',
    showEmailPublic: Boolean(me.showEmailPublic),
    showPhonePublic: Boolean(me.showPhonePublic),
    messagePermission: me.messagePermission || 'EVERYONE',
    canMessage: false,
    relationshipStatus: 'SELF',
    joinedAt: me.createdAt || null,
    stats: {
      postCount: 0,
      documentCount: 0,
      quizCount: 0,
      friendCount: 0,
      mutualFriendCount: 0,
    },
    followedSubjects: [],
  }
}

export default function PublicProfilePage({
  authenticated = false,
  currentUser,
  onLogout = () => {},
  selfMode = false,
  onUserUpdated,
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const { hasChatDock, openChatWindow } = useChat()
  const { userId, slug } = useParams()
  const targetUserId = userId || slug
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('posts')

  const [postsData, setPostsData] = useState([])
  const [docsData, setDocsData] = useState([])
  const [quizzesData, setQuizzesData] = useState([])
  const [friendsData, setFriendsData] = useState([])
  const [friendsPreview, setFriendsPreview] = useState([])
  const [tabLoading, setTabLoading] = useState(false)
  const [tabError, setTabError] = useState('')
  const [feedReload, setFeedReload] = useState(0)

  const [composerMode, setComposerMode] = useState(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [chatStarting, setChatStarting] = useState(false)
  const [reportingPost, setReportingPost] = useState(null)
  const [reportedPostIds, setReportedPostIds] = useState(() => new Set())
  const { toast, notify, dismiss } = useToast()
  const coverInputRef = useRef(null)
  const avatarInputRef = useRef(null)

  const loadProfile = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (selfMode) {
        const meRes = await getMyProfile()
        const normalized = normalizeSelfProfile(meRes.result || {}, currentUser?.id)
        if (normalized.userId && typeof getPublicUserProfile === 'function') {
          try {
            const pubRes = await getPublicUserProfile(normalized.userId, { authenticated: true })
            if (pubRes?.result) {
              normalized.stats = pubRes.result.stats || normalized.stats
              normalized.followedSubjects = pubRes.result.followedSubjects || []
            }
          } catch {
            // Keep basic profile if public stats endpoint is unavailable in isolated tests.
          }
        }
        setProfile(normalized)
      } else {
        if (!targetUserId) {
          setError('Không tìm thấy thông tin người dùng.')
          setLoading(false)
          return
        }
        const response = await getPublicUserProfile(targetUserId, { authenticated })
        setProfile(response.result)
      }
    } catch (err) {
      setError(err.message || 'Không thể tải hồ sơ người dùng.')
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }, [authenticated, currentUser?.id, selfMode, targetUserId])

  useEffect(() => {
    setActiveTab('posts')
    loadProfile()
  }, [loadProfile])

  useEffect(() => {
    if (!profile?.userId || profile.relationshipStatus === 'BLOCKED_BY_ME' || typeof getUserPublicFriends !== 'function') {
      setFriendsPreview([])
      return undefined
    }
    let active = true
    Promise.resolve(getUserPublicFriends(profile.userId, { page: 0, size: 6, authenticated }))
      .then((res) => {
        if (active) {
          setFriendsPreview(res?.result?.items || [])
        }
      })
      .catch(() => {
        if (active) setFriendsPreview([])
      })
    return () => { active = false }
  }, [authenticated, profile?.relationshipStatus, profile?.userId])

  useEffect(() => {
    if (!profile?.userId || profile.relationshipStatus === 'BLOCKED_BY_ME' || activeTab === 'about') {
      return undefined
    }
    const loader = activeTab === 'posts'
      ? getUserPublicPosts
      : activeTab === 'documents'
        ? getUserPublicDocuments
        : activeTab === 'quizzes'
          ? getUserPublicQuizzes
          : getUserPublicFriends
    if (typeof loader !== 'function') {
      return undefined
    }
    const size = activeTab === 'posts' ? 15 : activeTab === 'friends' ? 24 : 18
    let active = true
    setTabLoading(true)
    setTabError('')
    Promise.resolve(loader(profile.userId, { page: 0, size, authenticated }))
      .then((res) => {
        if (!active) return
        const items = res?.result?.items || []
        if (activeTab === 'posts') setPostsData(items)
        else if (activeTab === 'documents') setDocsData(items)
        else if (activeTab === 'quizzes') setQuizzesData(items)
        else setFriendsData(items)
      })
      .catch((err) => {
        if (active) setTabError(err.message || 'Không thể tải dữ liệu mục này.')
      })
      .finally(() => {
        if (active) setTabLoading(false)
      })
    return () => { active = false }
  }, [activeTab, authenticated, feedReload, profile?.relationshipStatus, profile?.userId])

  const isSelf = Boolean(
    profile && (selfMode || profile.relationshipStatus === 'SELF' || (currentUser?.id && profile.userId === currentUser.id)),
  )

  const handleCoverUpload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || photoBusy) return
    setPhotoBusy(true)
    try {
      const response = await uploadMyCover(file)
      setProfile((prev) => (prev ? { ...prev, coverUrl: response.result?.coverUrl || prev.coverUrl } : prev))
      notify('Đã cập nhật ảnh bìa.')
    } catch (err) {
      notify(err.message || 'Không thể tải ảnh bìa lên.', true)
    } finally {
      setPhotoBusy(false)
    }
  }

  const handleCoverRemove = async () => {
    if (photoBusy) return
    setPhotoBusy(true)
    try {
      await deleteMyCover()
      setProfile((prev) => (prev ? { ...prev, coverUrl: '' } : prev))
      notify('Đã xóa ảnh bìa.')
    } catch (err) {
      notify(err.message || 'Không thể xóa ảnh bìa.', true)
    } finally {
      setPhotoBusy(false)
    }
  }

  const handleAvatarUpload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || photoBusy) return
    setPhotoBusy(true)
    try {
      const response = await uploadMyAvatar(file)
      const nextAvatarUrl = response.result?.avatarUrl || ''
      setProfile((prev) => (prev ? { ...prev, avatarUrl: nextAvatarUrl } : prev))
      onUserUpdated?.({ avatarUrl: nextAvatarUrl })
      notify('Đã cập nhật ảnh đại diện.')
    } catch (err) {
      notify(err.message || 'Không thể tải ảnh đại diện lên.', true)
    } finally {
      setPhotoBusy(false)
    }
  }

  const createProfilePost = async (payload) => {
    const visibilityValue = await submitFeedPost(payload)
    setFeedReload((value) => value + 1)
    notify(visibilityValue === 'PRIVATE' ? 'Bài viết riêng tư đã được lưu.' : 'Bài viết đã được gửi kiểm duyệt thành công.')
  }

  const handleStartChat = async () => {
    if (!profile?.userId || chatStarting) return
    setChatStarting(true)
    try {
      const response = await openConversation(profile.userId)
      const conv = response?.result
      if (conv && hasChatDock && typeof window !== 'undefined' && window.innerWidth > 820) {
        openChatWindow(conv)
      } else {
        navigate(conv?.id ? `/messages?c=${encodeURIComponent(conv.id)}` : '/messages')
      }
    } catch (err) {
      notify(err.message || 'Không thể mở cuộc trò chuyện.', true)
    } finally {
      setChatStarting(false)
    }
  }

  const joinedLabel = profile?.joinedAt
    ? new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric' }).format(new Date(profile.joinedAt))
    : 'Chưa xác định'

  const academicSubtitle = [profile?.facultyName, profile?.majorName, profile?.cohort ? `Khóa ${profile.cohort}` : '']
    .filter(Boolean)
    .join(' · ') || 'Thành viên cộng đồng học tập EduShare'

  const friendCount = profile?.stats?.friendCount ?? friendsPreview.length

  return (
    <div className="public-profile-page">
      <HomeHeader
        activePage={selfMode ? '' : 'feed'}
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
      />

      <main id="main-content" className="fb-profile-shell">
        {location.state?.profileUpdated && (
          <p className="profile-message profile-message--success" role="status">
            Thông tin cá nhân đã được cập nhật.
          </p>
        )}

        {loading ? (
          <div className="public-profile-empty" role="status">
            Đang tải trang cá nhân…
          </div>
        ) : error ? (
          <div className="public-profile-empty" role="alert">
            <strong>Không thể hiển thị hồ sơ</strong>
            <span>{error}</span>
            <button type="button" className="social-btn social-btn--secondary" onClick={loadProfile}>
              Thử lại
            </button>
          </div>
        ) : profile && profile.relationshipStatus === 'BLOCKED_BY_ME' ? (
          <section className="fb-profile-header">
            <div className="fb-profile-hero__row" style={{ paddingTop: 28 }}>
              <UserAvatar name={profile.fullName} avatarUrl={profile.avatarUrl} size="xl" />
              <div className="public-profile-hero__identity">
                <h1>{profile.fullName}</h1>
                <p>Bạn đã chặn người dùng này. Bỏ chặn để xem lại bài viết và thông tin hồ sơ.</p>
              </div>
              <FriendActionButtons
                userId={profile.userId}
                relationshipStatus={profile.relationshipStatus}
                authenticated={authenticated}
                onStatusChange={() => loadProfile()}
                onNotify={(msg, isErr) => notify(msg, isErr)}
              />
            </div>
          </section>
        ) : profile && (
          <>
            <section className="fb-profile-header">
              <div
                className="fb-profile-cover"
                style={profile.coverUrl
                  ? { backgroundImage: `url(${profile.coverUrl})` }
                  : undefined}
              >
                {!profile.coverUrl && isSelf && (
                  <span className="fb-profile-cover__hint">Thêm ảnh bìa để cá nhân hóa trang của bạn</span>
                )}
                {isSelf && (
                  <div className="fb-cover-actions">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Chọn ảnh bìa"
                      className="sr-only"
                      onChange={handleCoverUpload}
                    />
                    <button
                      type="button"
                      className="fb-cover-btn"
                      disabled={photoBusy}
                      onClick={() => coverInputRef.current?.click()}
                    >
                      <Icon name="camera" size={15} />
                      <span>{profile.coverUrl ? 'Đổi ảnh bìa' : 'Thêm ảnh bìa'}</span>
                    </button>
                    {profile.coverUrl && (
                      <button
                        type="button"
                        className="fb-cover-btn fb-cover-btn--danger"
                        disabled={photoBusy}
                        aria-label="Xóa ảnh bìa"
                        onClick={handleCoverRemove}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="fb-profile-hero__row">
                <div className="fb-profile-avatar-wrap">
                  <UserAvatar name={profile.fullName} avatarUrl={profile.avatarUrl} size="xl" />
                  {isSelf && (
                    <>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        aria-label="Chọn ảnh đại diện"
                        className="sr-only"
                        onChange={handleAvatarUpload}
                      />
                      <button
                        type="button"
                        className="fb-avatar-edit-btn"
                        aria-label="Đổi ảnh đại diện"
                        disabled={photoBusy}
                        onClick={() => avatarInputRef.current?.click()}
                      >
                        <Icon name="camera" size={16} />
                      </button>
                    </>
                  )}
                </div>

                <div className="public-profile-hero__identity">
                  <h1>{profile.fullName}</h1>
                  <button
                    type="button"
                    className="public-profile-hero__stats-inline fb-friends-trigger"
                    onClick={() => setActiveTab('friends')}
                  >
                    <b>{friendCount}</b> người bạn
                    {profile.stats?.mutualFriendCount > 0 && (
                      <> · <b>{profile.stats.mutualFriendCount}</b> bạn chung</>
                    )}
                  </button>
                  <p>{academicSubtitle}</p>
                </div>

                <div className="fb-profile-hero__actions">
                  {isSelf ? (
                    <>
                      <button
                        type="button"
                        className="social-btn social-btn--primary"
                        onClick={() => setComposerMode('base')}
                      >
                        <Icon name="plus" size={16} /> Tạo bài viết
                      </button>
                      <Link className="social-btn social-btn--secondary" to="/profile/edit">
                        <Icon name="edit" size={16} /> Chỉnh sửa trang cá nhân
                      </Link>
                    </>
                  ) : (
                    <>
                      <FriendActionButtons
                        userId={profile.userId}
                        relationshipStatus={profile.relationshipStatus}
                        authenticated={authenticated}
                        showBlock
                        onStatusChange={(nextStatus) => {
                          setProfile((prev) => (prev ? { ...prev, relationshipStatus: nextStatus } : prev))
                          if (nextStatus === 'FRIENDS' || nextStatus === 'NONE' || nextStatus === 'BLOCKED_BY_ME') {
                            loadProfile()
                          }
                        }}
                        onNotify={(msg, isErr) => notify(msg, isErr)}
                      />
                      {authenticated && profile.relationshipStatus !== 'BLOCKED_BY_THEM' && (
                        profile.canMessage ? (
                          <button
                            type="button"
                            className="social-btn social-btn--secondary"
                            disabled={chatStarting}
                            onClick={handleStartChat}
                          >
                            {chatStarting ? 'Đang mở…' : 'Nhắn tin'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="social-btn social-btn--ghost"
                            disabled
                            title="Người dùng này chỉ nhận tin nhắn từ bạn bè"
                          >
                            Chỉ bạn bè nhắn tin
                          </button>
                        )
                      )}
                    </>
                  )}
                </div>
              </div>

              <nav className="public-profile-tabs" role="tablist" aria-label="Nội dung trang cá nhân">
                {PROFILE_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.key}
                    className={activeTab === tab.key ? 'is-active' : ''}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>
            </section>

            {activeTab === 'posts' ? (
              <div className="fb-profile-grid">
                <aside className="fb-profile-sidebar">
                  <section className="public-profile-card" id="about">
                    <h2>Giới thiệu</h2>
                    <p className="fb-about-bio">{profile.bio || (isSelf ? 'Hãy thêm đôi dòng giới thiệu bản thân.' : 'Thành viên cộng đồng học tập EduShare.')}</p>
                    <ul className="fb-about-list">
                      <li>
                        <Icon name="building" size={16} />
                        <span>Khoa <strong>{profile.facultyName || 'Chưa cập nhật'}</strong></span>
                      </li>
                      <li>
                        <Icon name="graduation" size={16} />
                        <span>Ngành <strong>{profile.majorName || 'Chưa cập nhật'}</strong></span>
                      </li>
                      {profile.cohort && (
                        <li>
                          <Icon name="calendar" size={16} />
                          <span>Khóa <strong>{profile.cohort}</strong></span>
                        </li>
                      )}
                      <li>
                        <Icon name="calendar" size={16} />
                        <span>Tham gia từ {joinedLabel}</span>
                      </li>
                      {profile.email && (
                        <li>
                          <Icon name="mail" size={16} />
                          <span>{profile.email}</span>
                        </li>
                      )}
                      {profile.phone && (
                        <li>
                          <Icon name="phone" size={16} />
                          <span>{profile.phone}</span>
                        </li>
                      )}
                    </ul>
                    {isSelf && (
                      <div className="fb-about-self-footer">
                        <div className="fb-privacy-pills">
                          <span>Email: <b>{profile.showEmailPublic ? 'Công khai' : 'Riêng tư'}</b></span>
                          <span>SĐT: <b>{profile.showPhonePublic ? 'Công khai' : 'Riêng tư'}</b></span>
                        </div>
                        <Link className="social-btn social-btn--secondary fb-full-btn" to="/profile/edit">
                          Chỉnh sửa chi tiết
                        </Link>
                        <Link className="fb-sub-link" state={{ email: profile.email }} to="/forgot-password">
                          <Icon name="lock" size={14} /> Đổi mật khẩu
                        </Link>
                      </div>
                    )}
                  </section>

                  <section className="public-profile-card public-profile-card--stats">
                    <h2>Hoạt động học tập</h2>
                    <div className="fb-stats-row">
                      <div><strong className="tabular-nums">{profile.stats?.postCount ?? postsData.length}</strong><span>Bài viết</span></div>
                      <div><strong className="tabular-nums">{profile.stats?.documentCount ?? 0}</strong><span>Tài liệu</span></div>
                      <div><strong className="tabular-nums">{profile.stats?.quizCount ?? 0}</strong><span>Quiz</span></div>
                    </div>
                    {profile.followedSubjects?.length > 0 && (
                      <div className="fb-followed-block">
                        <h3>Môn học quan tâm</h3>
                        <div className="public-profile-tags">
                          {profile.followedSubjects.map((subj) => (
                            <Link key={subj.id} to={`/subjects/${subj.id}`}>
                              {subj.code} · {subj.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>

                  <section className="public-profile-card">
                    <div className="fb-card-head">
                      <div>
                        <h2>Bạn bè</h2>
                        <small>{friendCount} người bạn</small>
                      </div>
                      <button type="button" className="fb-link-btn" onClick={() => setActiveTab('friends')}>
                        Xem tất cả
                      </button>
                    </div>
                    {friendsPreview.length > 0 ? (
                      <div className="fb-friends-mini-grid">
                        {friendsPreview.slice(0, 6).map((friend) => (
                          <Link key={friend.userId} to={`/users/${friend.userId}`} className="fb-friend-mini">
                            <UserAvatar name={friend.fullName} avatarUrl={friend.avatarUrl} size="lg" />
                            <span>{friend.fullName}</span>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="fb-empty-inline">
                        {isSelf ? 'Kết nối thêm bạn học để hiển thị tại đây.' : 'Chưa có danh sách bạn bè hiển thị.'}
                      </p>
                    )}
                  </section>
                </aside>

                <div className="fb-profile-stream">
                  {isSelf && (
                    <FeedComposerBox
                      userName={profile.fullName}
                      userAvatarUrl={profile.avatarUrl}
                      onOpen={setComposerMode}
                    />
                  )}
                  <section className="public-profile-section fb-posts-section" id="posts">
                    <header>
                      <div>
                        <h2>Bài viết của {profile.fullName}</h2>
                        <p>Các chia sẻ và thảo luận đã kiểm duyệt</p>
                      </div>
                      <span className="tabular-nums">{profile.stats?.postCount ?? postsData.length} bài viết</span>
                    </header>
                    {tabLoading ? (
                      <div className="public-profile-empty" role="status">Đang tải bài viết…</div>
                    ) : tabError ? (
                      <div className="public-profile-empty" role="alert">{tabError}</div>
                    ) : postsData.length ? (
                      <div className="public-profile-feed-list">
                        {postsData.map((post) => (
                          <PostCard
                            key={post.id}
                            post={post}
                            authenticated={authenticated}
                            currentUser={currentUser}
                            reported={reportedPostIds.has(post.id)}
                            onReport={setReportingPost}
                            onNotify={(msg, isErr) => notify(msg, isErr)}
                            onDeleted={(deletedPostId) => {
                              setPostsData((prev) => prev.filter((item) => item.id !== deletedPostId))
                              setProfile((prev) => (prev?.stats ? {
                                ...prev,
                                stats: {
                                  ...prev.stats,
                                  postCount: Math.max(0, (prev.stats.postCount ?? 1) - 1),
                                },
                              } : prev))
                            }}
                            onUpdated={({ postId, visibility }) => {
                              if (visibility === 'PRIVATE') {
                                setPostsData((prev) => prev.filter((item) => item.id !== postId))
                              } else {
                                setFeedReload((value) => value + 1)
                              }
                            }}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="public-profile-empty">
                        <Icon name="file" size={28} />
                        <strong>Chưa có bài viết công khai</strong>
                        <span>Khi {profile.fullName} chia sẻ bài viết, nội dung sẽ hiển thị tại đây.</span>
                      </div>
                    )}
                  </section>
                </div>
              </div>
            ) : (
              <div className="fb-profile-fulltab">
                {activeTab === 'documents' && (
                  <section className="public-profile-section" id="documents">
                    <header>
                      <div>
                        <h2>Tài liệu đã chia sẻ</h2>
                        <p>Tài liệu học tập đã được phê duyệt</p>
                      </div>
                      <span className="tabular-nums">{profile.stats?.documentCount ?? docsData.length} tài liệu</span>
                    </header>
                    {tabLoading ? (
                      <div className="public-profile-empty" role="status">Đang tải tài liệu…</div>
                    ) : tabError ? (
                      <div className="public-profile-empty" role="alert">{tabError}</div>
                    ) : docsData.length ? (
                      <ul className="public-profile-doc-list">
                        {docsData.map((doc) => (
                          <li key={doc.id}>
                            <Link to={`/documents/${doc.id}`} className="public-profile-doc-item">
                              <span className="public-profile-doc-item__badge">{doc.fileType || 'FILE'}</span>
                              <div>
                                <strong>{doc.title}</strong>
                                <small>
                                  {[doc.subjectCode, doc.subjectName, formatDocumentSize(doc.fileSize), formatDocumentDate(doc.createdAt)]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </small>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="public-profile-empty">
                        <Icon name="file" size={28} />
                        <strong>Chưa có tài liệu nào</strong>
                      </div>
                    )}
                  </section>
                )}

                {activeTab === 'quizzes' && (
                  <section className="public-profile-section" id="quizzes">
                    <header>
                      <div>
                        <h2>Bộ Quiz ôn tập</h2>
                        <p>Các bộ câu hỏi trắc nghiệm công khai</p>
                      </div>
                      <span className="tabular-nums">{profile.stats?.quizCount ?? quizzesData.length} bộ quiz</span>
                    </header>
                    {tabLoading ? (
                      <div className="public-profile-empty" role="status">Đang tải quiz…</div>
                    ) : tabError ? (
                      <div className="public-profile-empty" role="alert">{tabError}</div>
                    ) : quizzesData.length ? (
                      <div className="quiz-grid">
                        {quizzesData.map((quiz) => (
                          <QuizCard key={quiz.id} quiz={quiz} />
                        ))}
                      </div>
                    ) : (
                      <div className="public-profile-empty">
                        <Icon name="book" size={28} />
                        <strong>Chưa có bộ quiz công khai</strong>
                      </div>
                    )}
                  </section>
                )}

                {activeTab === 'friends' && (
                  <section className="public-profile-section" id="friends">
                    <header>
                      <div>
                        <h2>Bạn bè của {profile.fullName}</h2>
                      </div>
                      <span className="tabular-nums">{friendCount} bạn bè</span>
                    </header>
                    {tabLoading ? (
                      <div className="public-profile-empty" role="status">Đang tải danh sách bạn bè…</div>
                    ) : tabError ? (
                      <div className="public-profile-empty" role="alert">{tabError}</div>
                    ) : friendsData.length ? (
                      <div className="social-user-grid">
                        {friendsData.map((friend) => (
                          <article className="social-user-card" key={friend.userId}>
                            <Link className="social-user-card__identity" to={`/users/${friend.userId}`}>
                              <UserAvatar name={friend.fullName} avatarUrl={friend.avatarUrl} size="md" />
                              <div className="social-user-card__info">
                                <strong>{friend.fullName}</strong>
                                <small>{friend.majorName || friend.facultyName || 'Thành viên EduShare'}</small>
                                {friend.mutualFriendsCount > 0 && (
                                  <span className="social-user-card__mutual">{friend.mutualFriendsCount} bạn chung</span>
                                )}
                              </div>
                            </Link>
                            <FriendActionButtons
                              userId={friend.userId}
                              relationshipStatus={friend.relationshipStatus}
                              authenticated={authenticated}
                              compact
                              onStatusChange={(nextStatus) => {
                                setFriendsData((prev) =>
                                  prev.map((item) =>
                                    item.userId === friend.userId
                                      ? { ...item, relationshipStatus: nextStatus }
                                      : item))
                              }}
                              onNotify={(msg, isErr) => notify(msg, isErr)}
                            />
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="public-profile-empty">
                        <strong>Chưa có bạn bè hiển thị</strong>
                      </div>
                    )}
                  </section>
                )}

                {activeTab === 'about' && (
                  <section className="public-profile-section" id="about-detail">
                    <header>
                      <div><h2>Thông tin chi tiết</h2></div>
                      {isSelf && (
                        <Link className="social-btn social-btn--secondary social-btn--sm" to="/profile/edit">
                          <Icon name="edit" size={14} /> Chỉnh sửa
                        </Link>
                      )}
                    </header>
                    <div className="public-profile-about-list">
                      <p>{profile.bio || 'Thành viên chưa thêm lời giới thiệu.'}</p>
                      <div><Icon name="building" /> <span>Khoa: <strong>{profile.facultyName || 'Chưa cập nhật'}</strong></span></div>
                      <div><Icon name="book" /> <span>Chuyên ngành: <strong>{profile.majorName || 'Chưa cập nhật'}</strong></span></div>
                      {profile.cohort && <div><Icon name="calendar" /> <span>Khóa: {profile.cohort}</span></div>}
                      <div><Icon name="calendar" /> <span>Tham gia từ {joinedLabel}</span></div>
                      {profile.email ? (
                        <div><Icon name="mail" /> <span>{profile.email}</span></div>
                      ) : (
                        <div className="is-muted"><Icon name="lock" /> <span>Email đang ở chế độ riêng tư</span></div>
                      )}
                      {profile.phone && (
                        <div><Icon name="phone" /> <span>{profile.phone}</span></div>
                      )}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>

      <PortalFooter authenticated={authenticated} />
      {isSelf && (
        <PostComposerModal
          mode={composerMode}
          userName={profile?.fullName || currentUser?.fullName || 'Sinh viên'}
          userAvatarUrl={profile?.avatarUrl || currentUser?.avatarUrl}
          onClose={() => setComposerMode(null)}
          onSubmit={createProfilePost}
        />
      )}
      <ReportModal
        open={Boolean(reportingPost)}
        targetType="POST"
        targetId={reportingPost?.id}
        targetLabel={reportingPost?.content || 'Bài viết có tệp đính kèm'}
        onClose={() => setReportingPost(null)}
        onSubmitted={() => {
          if (reportingPost?.id) {
            setReportedPostIds((previous) => new Set([...previous, reportingPost.id]))
          }
          notify('Đã gửi báo cáo bài viết. Cảm ơn bạn đã góp ý.')
        }}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  )
}
