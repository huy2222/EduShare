import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import { getAcademicCatalog } from '../services/academicApi'
import { uploadDocument } from '../services/documentApi'
import { documentTypeOptions, getAcademicYearOptions } from '../services/documentDisplay'
import { getMyProfile, updateMyProfile, uploadMyAvatar, uploadMyCover, deleteMyCover } from '../services/profileApi'
import { getMyPostDetail, getMyPosts, submitMyPostForReview, updateMyPost, uploadPostImage } from '../services/postApi'
import PortalFooter from '../components/PortalFooter'
import '../styles/profile.css'
import '../styles/my-posts.css'
import '../styles/post-edit.css'

const sidebarItems = [
  { icon: 'user', label: 'Hồ sơ cá nhân', href: '/profile', key: 'profile' },
  { icon: 'users', label: 'Bạn bè', href: '/friends', key: 'friends' },
  { icon: 'post', label: 'Bài viết của tôi', href: '/my-posts', key: 'posts' },
  { icon: 'bookmark', label: 'Bài viết đã lưu', href: '/feed?view=saved', key: 'savedPosts' },
  { icon: 'folder', label: 'Tài liệu của tôi', href: '/my-documents', key: 'documents' },
  { icon: 'bookmark', label: 'Tài liệu yêu thích', href: '/favorites', key: 'favorites' },
  { icon: 'download', label: 'Lịch sử tải xuống', href: '/downloads', key: 'downloads' },
  { icon: 'bell', label: 'Thông báo', href: '/notifications', key: 'notifications' },
  { icon: 'lock', label: 'Phiên đăng nhập', href: '/sessions', key: 'sessions' },
]

const EMPTY_PROFILE = {
  userId: '',
  fullName: '',
  email: '',
  phone: '',
  bio: '',
  cohort: '',
  avatarUrl: '',
  coverUrl: '',
  facultyId: '',
  majorId: '',
  showEmailPublic: false,
  showPhonePublic: false,
  messagePermission: 'EVERYONE',
}

export function ProfileIcon({ name, size = 20 }) {
  const paths = {
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    folder: <path d="M3 7h6l2 2h10v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />,
    bookmark: <path d="M6 3h12v18l-6-4-6 4Z" />,
    download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" /></>,
    post: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h5M8 17h8" /></>,
    file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h4M9 13h6M9 17h6" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    building: <><path d="M3 21h18M5 21V7l7-4 7 4v14" /><path d="M9 10h1M14 10h1M9 14h1M14 14h1" /></>,
    graduation: <><path d="m2 8 10-5 10 5-10 5Z" /><path d="M6 10v5c3 3 9 3 12 0v-5" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    save: <><path d="M5 3h12l2 2v16H5Z" /><path d="M8 3v6h8V3M8 21v-7h8v7" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    phone: <path d="M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z" />,
    camera: <><path d="M14.5 4 16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l1.5-3Z" /><circle cx="12" cy="13" r="3" /></>,
    link: <><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2" /><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    grid: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M9 7V4h6v3M6 7l1 14h10l1-14" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 0 20M12 2a15.3 15.3 0 0 0 0 20" /></>,
  }

  return (
    <svg aria-hidden="true" fill="none" height={size} viewBox="0 0 24 24" width={size} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
      {paths[name]}
    </svg>
  )
}

function getInitials(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  return (parts.length ? `${parts[0][0]}${parts.length > 1 ? parts.at(-1)[0] : ''}` : 'ES').toUpperCase()
}

function ProfileAvatar({ profile, previewUrl = '', className = '' }) {
  const source = previewUrl || profile?.avatarUrl
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => setImageFailed(false), [source])

  if (source && !imageFailed) {
    return <img alt={`Ảnh đại diện của ${profile?.fullName || 'người dùng'}`} className={`profile-avatar ${className}`} onError={() => setImageFailed(true)} src={source} />
  }

  return <span aria-label="Ảnh đại diện mặc định" className={`profile-avatar profile-avatar--fallback ${className}`}>{getInitials(profile?.fullName)}</span>
}

function ProfileSidebar({ active = 'profile', editMode = false }) {
  return (
    <aside className="profile-sidebar">
      <p>Không gian cá nhân</p>
      <nav aria-label="Không gian cá nhân">
        {sidebarItems.map((item) => (
          <Link
            className={active === item.key ? 'profile-sidebar__active' : ''}
            aria-current={active === item.key ? 'page' : undefined}
            to={item.href}
            key={item.key}
          >
            <ProfileIcon name={item.icon} size={20} />
            {item.label}
          </Link>
        ))}
      </nav>
      {editMode && (
        <div className="profile-contributor">
          <span><ProfileIcon name="graduation" size={18} /></span>
          <div><strong>Hồ sơ học thuật</strong><small>Cập nhật khoa và chuyên ngành</small></div>
        </div>
      )}
    </aside>
  )
}

export function ProfileShell({ authenticated, currentUser, onLogout, activeSidebar = 'profile', editMode = false, children }) {
  const [searchInput, setSearchInput] = useState('')
  const navigate = useNavigate()

  return (
    <div className="profile-page">
      <HomeHeader
        activePage=""
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
        onSearchChange={(event) => setSearchInput(event.target.value)}
        onSearchSubmit={(event) => {
          event.preventDefault()
          const q = searchInput.trim()
          navigate(q ? `/explore?${new URLSearchParams({ query: q })}` : '/explore')
        }}
        searchInput={searchInput}
      />
      <main className="profile-main">
        <ProfileSidebar active={activeSidebar} editMode={editMode} />
        <div className="profile-content">{children}</div>
      </main>
      <PortalFooter authenticated={authenticated} />
    </div>
  )
}

export function ProfilePage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const location = useLocation()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadProfile = () => {
    setLoading(true)
    setError('')
    getMyProfile()
      .then((response) => setProfile(response.result))
      .catch((requestError) => setError(requestError.message || 'Không thể tải hồ sơ cá nhân.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadProfile()
  }, [])

  const joinedAt = profile?.createdAt
    ? new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric' }).format(new Date(profile.createdAt))
    : 'Chưa xác định'

  return (
    <ProfileShell authenticated={authenticated} currentUser={currentUser} onLogout={onLogout}>
      {location.state?.profileUpdated && (
        <p className="profile-message profile-message--success" role="status">Thông tin cá nhân đã được cập nhật.</p>
      )}

      {loading && <div className="profile-state" role="status">Đang tải hồ sơ cá nhân…</div>}

      {!loading && error && (
        <div className="profile-state profile-state--error" role="alert">
          <p>{error}</p>
          <button onClick={loadProfile} type="button">Thử lại</button>
        </div>
      )}

      {!loading && !error && profile && (
        <>
          <section className="profile-overview-card">
            {profile.coverUrl && (
              <div
                className="profile-overview-card__cover"
                style={{ backgroundImage: `url(${profile.coverUrl})` }}
              />
            )}
            <div className="profile-overview-card__body">
              <ProfileAvatar className="profile-avatar--hero" profile={profile} />
              <div className="profile-overview-card__identity">
                <div className="profile-name-row">
                  <h1>{profile.fullName}</h1>
                  {profile.cohort && <span className="profile-cohort-tag">Khóa {profile.cohort}</span>}
                </div>
                <p className="profile-email"><ProfileIcon name="mail" size={16} /> {profile.email}</p>
                <div className="profile-education-grid">
                  <div><span><ProfileIcon name="building" size={18} /></span><small>Khoa</small><strong>{profile.facultyName || 'Chưa cập nhật'}</strong></div>
                  <div><span><ProfileIcon name="graduation" size={18} /></span><small>Chuyên ngành</small><strong>{profile.majorName || 'Chưa cập nhật'}</strong></div>
                </div>
                <p className="profile-meta"><ProfileIcon name="calendar" size={15} /> Tham gia: {joinedAt}</p>
              </div>
              <div className="profile-overview-card__actions">
                <Link to="/profile/edit"><ProfileIcon name="edit" size={17} /> Chỉnh sửa hồ sơ</Link>
                {profile.userId && (
                  <Link className="profile-overview-card__public" to={`/users/${profile.userId}`}>
                    <ProfileIcon name="globe" size={17} /> Xem trang công khai
                  </Link>
                )}
                <Link className="profile-overview-card__password" state={{ email: profile.email }} to="/forgot-password"><ProfileIcon name="lock" size={17} /> Đổi mật khẩu</Link>
              </div>
            </div>
            <div className="profile-overview-card__about">
              <h2>Giới thiệu bản thân</h2>
              <p>{profile.bio || 'Bạn chưa thêm phần giới thiệu bản thân.'}</p>
              <div className="profile-contact-row">
                <ProfileIcon name="phone" size={17} />
                <span>{profile.phone || 'Chưa cập nhật số điện thoại'}</span>
              </div>
              <div className="profile-privacy-summary">
                <span>Email công khai: <b>{profile.showEmailPublic ? 'Hiển thị' : 'Đang ẩn'}</b></span>
                <span>SĐT công khai: <b>{profile.showPhonePublic ? 'Hiển thị' : 'Đang ẩn'}</b></span>
                <span>Nhận tin nhắn: <b>{profile.messagePermission === 'FRIENDS_ONLY' ? 'Chỉ bạn bè' : 'Mọi người'}</b></span>
              </div>
            </div>
          </section>
        </>
      )}
    </ProfileShell>
  )
}

export function MyPostsPage({ authenticated = false, onLogout = () => {} }) {
  return (
    <ProfileShell activeSidebar="posts" authenticated={authenticated} onLogout={onLogout}>
      <MyPostsSection />
    </ProfileShell>
  )
}

function MyPostsSection() {
  const navigate = useNavigate()
  const MY_POST_PAGE_SIZE = 6
  const [posts, setPosts] = useState([])
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('newest')
  const [view, setView] = useState('grid')
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getMyPosts(0, 50)
      .then((response) => {
        if (!active) return
        setPosts(response.result?.items || [])
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Không thể tải danh sách bài viết.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const visiblePosts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('vi')
    return posts
      .filter((post) => filter === 'all' || getMyPostStatus(post).key === filter)
      .filter((post) => !normalizedQuery || (post.content || '').toLocaleLowerCase('vi').includes(normalizedQuery))
      .sort((left, right) => sort === 'oldest'
        ? new Date(left.createdAt) - new Date(right.createdAt)
        : new Date(right.createdAt) - new Date(left.createdAt))
  }, [filter, posts, query, sort])

  const countFor = (key) => key === 'all' ? posts.length : posts.filter((post) => getMyPostStatus(post).key === key).length
  const totalPages = Math.max(1, Math.ceil(visiblePosts.length / MY_POST_PAGE_SIZE))
  const pagedPosts = visiblePosts.slice(page * MY_POST_PAGE_SIZE, (page + 1) * MY_POST_PAGE_SIZE)
  const pageStart = visiblePosts.length === 0 ? 0 : page * MY_POST_PAGE_SIZE + 1
  const pageEnd = Math.min((page + 1) * MY_POST_PAGE_SIZE, visiblePosts.length)

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages - 1))
  }, [totalPages])

  const changeFilter = (nextFilter) => {
    setFilter(nextFilter)
    setPage(0)
  }

  const changeQuery = (nextQuery) => {
    setQuery(nextQuery)
    setPage(0)
  }

  return (
    <>
      <section className="my-posts-heading">
        <div>
          <span className="my-posts-eyebrow">QUẢN LÝ CÁ NHÂN</span>
          <h1>Bài viết của tôi</h1>
          <p>Quản lý bài viết đã đăng và theo dõi trạng thái kiểm duyệt.</p>
        </div>
        <Link className="my-posts-create" to="/feed"><ProfileIcon name="edit" size={16} /> Tạo bài viết</Link>
      </section>

      <section className="my-post-stats" aria-label="Thống kê bài viết">
        <article><span className="my-post-stat-icon my-post-stat-icon--blue"><ProfileIcon name="post" size={22} /></span><div><small>Tổng bài viết</small><strong>{posts.length}</strong></div></article>
        <article><span className="my-post-stat-icon my-post-stat-icon--green"><ProfileIcon name="check" size={22} /></span><div><small>Đã đăng</small><strong>{countFor('published')}</strong></div></article>
        <article><span className="my-post-stat-icon my-post-stat-icon--amber"><ProfileIcon name="calendar" size={22} /></span><div><small>Chờ duyệt</small><strong>{countFor('pending')}</strong></div></article>
        <article><span className="my-post-stat-icon my-post-stat-icon--red"><ProfileIcon name="info" size={22} /></span><div><small>Bị từ chối</small><strong>{countFor('rejected')}</strong></div></article>
      </section>

      <section className="my-posts-panel" aria-labelledby="my-posts-title">
        <h2 className="sr-only" id="my-posts-title">Danh sách bài viết</h2>
        <div className="my-posts-toolbar">
          <div className="my-post-tabs" role="tablist" aria-label="Lọc bài viết">
            {[['all', 'Tất cả'], ['published', 'Đã đăng'], ['pending', 'Chờ duyệt'], ['rejected', 'Bị từ chối']].map(([key, label]) => (
              <button aria-selected={filter === key} className={filter === key ? 'is-active' : ''} key={key} onClick={() => changeFilter(key)} role="tab" type="button">{label} ({countFor(key)})</button>
            ))}
          </div>
          <div className="my-post-controls">
            <label className="my-post-search"><ProfileIcon name="search" size={16} /><span className="sr-only">Tìm bài viết</span><input onChange={(event) => changeQuery(event.target.value)} placeholder="Tìm bài viết đã tạo..." type="search" value={query} /></label>
            <select aria-label="Sắp xếp bài viết" onChange={(event) => { setSort(event.target.value); setPage(0) }} value={sort}><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option></select>
            <button aria-label={view === 'grid' ? 'Chuyển sang danh sách' : 'Chuyển sang lưới'} className="my-post-view-toggle" onClick={() => setView(view === 'grid' ? 'list' : 'grid')} type="button"><ProfileIcon name="grid" size={17} /></button>
          </div>
        </div>

        {loading && <div className="my-post-empty">Đang tải bài viết…</div>}
        {!loading && error && <div className="my-post-empty my-post-empty--error" role="alert">{error}</div>}
        {!loading && !error && pagedPosts.length > 0 && (
          <div className={`my-post-grid ${view === 'list' ? 'my-post-grid--list' : ''}`}>
            {pagedPosts.map((post) => {
              const status = getMyPostStatus(post)
              const content = post.content?.trim() || 'Bài viết có tệp đính kèm.'
              return (
                <article
                  aria-label={`Xem chi tiết bài viết: ${content.slice(0, 80)}`}
                  className={`my-post-card my-post-card--${status.tone}`}
                  key={post.id}
                  onClick={() => navigate(`/my-posts/${post.id}`)}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') navigate(`/my-posts/${post.id}`) }}
                  role="link"
                  tabIndex={0}
                >
                  <header><div><span className="my-post-kind">BÀI VIẾT</span><span className={`my-post-status my-post-status--${status.tone}`}>{status.label}</span></div><span className="my-post-attachments">{(post.imageCount || 0) + (post.documentCount || 0)} tệp</span></header>
                  <p className="my-post-meta"><ProfileIcon name="post" size={13} /> Bài viết <i>•</i> Đăng lúc: {formatProfilePostDate(post.createdAt)}</p>
                  <h2>{content}</h2>
                  {status.reason && <p className="my-post-reason">Lý do: {status.reason}</p>}
                  <footer><div className="my-post-metrics"><span title="Ảnh đính kèm">▧ {post.imageCount || 0}</span><span title="Tài liệu đính kèm">▤ {post.documentCount || 0}</span><span title="Lượt thích">☆ {post.reactions || 0}</span><span title="Bình luận">□ {post.comments || 0}</span></div><Link className="my-post-detail-link" onClick={(event) => event.stopPropagation()} to={`/my-posts/${post.id}`}>Xem chi tiết</Link></footer>
                </article>
              )
            })}
          </div>
        )}
        {!loading && !error && pagedPosts.length === 0 && <div className="my-post-empty">Bạn chưa có bài viết trong mục này.</div>}
        <footer className="my-post-pagination"><span>Hiển thị <strong>{pageStart} - {pageEnd}</strong> trong tổng số <strong>{visiblePosts.length}</strong> bài viết</span><nav aria-label="Phân trang"><button aria-label="Trang trước" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))} type="button">‹</button>{Array.from({ length: totalPages }, (_, index) => index).slice(0, 5).map((index) => <button aria-current={page === index ? 'page' : undefined} key={index} onClick={() => setPage(index)} type="button">{index + 1}</button>)}<button aria-label="Trang sau" disabled={page >= totalPages - 1} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))} type="button">›</button></nav></footer>
      </section>
    </>
  )
}

export function MyPostDetailPage({ authenticated = false, onLogout = () => {} }) {
  const { id } = useParams()
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [editContent, setEditContent] = useState('')
  const [editVisibility, setEditVisibility] = useState('PUBLIC')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')

  const loadDetail = () => {
    setError('')
    let active = true
    getMyPostDetail(id)
      .then((response) => active && setDetail(response.result))
      .catch((requestError) => active && setError(requestError.message || 'Không thể tải chi tiết bài viết.'))
    return () => { active = false }
  }

  useEffect(() => loadDetail(), [id])

  const startEditing = () => {
    setEditContent(detail?.content || '')
    setEditVisibility(detail?.visibility || 'PUBLIC')
    setSaveError('')
    setSaveMessage('')
    setEditing(true)
  }

  const cancelEditing = () => {
    setEditing(false)
    setSaveError('')
  }

  const savePost = async (submitAfterSave, attachments = {}) => {
    setSaving(true)
    setSaveError('')
    setSaveMessage('')
    try {
      const imageRequests = []
      for (const image of attachments.images || []) {
        if (image.kind === 'existing') {
          imageRequests.push({ existingImageId: image.id, displayOrder: imageRequests.length })
          continue
        }
        const response = await uploadPostImage(image.file)
        imageRequests.push({ uploadReference: response.result.uploadReference, displayOrder: imageRequests.length })
      }
      const documentRequests = []
      const attachedDocumentIds = new Set()
      for (const document of attachments.documents || []) {
        if (document.kind === 'new' && (!document.file || !document.title?.trim() || !document.facultyId || !document.majorId || !document.subjectId || !document.documentType)) {
          throw new Error('Vui lòng chọn tệp và điền đủ thông tin cho từng tài liệu mới.')
        }
      }
      for (const document of attachments.documents || []) {
        let documentId = document.id
        if (document.kind === 'new') {
          const response = await uploadDocument({
            title: document.title.trim(),
            description: document.description?.trim() || null,
            documentType: document.documentType,
            semester: document.semester || null,
            academicYear: document.academicYear || null,
            facultyId: document.facultyId,
            majorId: document.majorId,
            subjectId: document.subjectId,
          }, document.file)
          documentId = response.result.id
        }
        if (documentId && !attachedDocumentIds.has(documentId)) {
          attachedDocumentIds.add(documentId)
          documentRequests.push({ documentId, displayOrder: documentRequests.length })
        }
      }
      await updateMyPost(id, {
        content: editContent,
        visibility: editVisibility,
        images: imageRequests,
        documents: documentRequests,
      })
      if (submitAfterSave && editVisibility !== 'PRIVATE') await submitMyPostForReview(id)
      await getMyPostDetail(id).then((response) => setDetail(response.result))
      setEditing(false)
      setSaveMessage(editVisibility === 'PRIVATE'
        ? 'Đã lưu bài viết ở chế độ riêng tư.'
        : submitAfterSave ? 'Phiên bản mới đã được gửi để kiểm duyệt.' : 'Đã lưu phiên bản mới ở dạng bản nháp.')
    } catch (requestError) {
      setSaveError(requestError.message || 'Không thể lưu bài viết. Vui lòng thử lại.')
    } finally {
      setSaving(false)
    }
  }

  const status = detail ? getMyPostStatus({
    postStatus: detail.status,
    versionStatus: detail.versionStatus,
    rejectionReason: detail.rejectionReason,
    visibility: detail.visibility,
  }) : null

  return (
    <ProfileShell activeSidebar="posts" authenticated={authenticated} onLogout={onLogout}>
      <div className="profile-post-detail-breadcrumb"><Link to="/my-posts">Bài viết của tôi</Link><span>›</span><span>Chi tiết bài viết</span></div>
      {error && <p className="profile-posts-state profile-posts-state--error" role="alert">{error}</p>}
      {!error && !detail && <p className="profile-posts-state">Đang tải chi tiết bài viết…</p>}
      {detail && (
        <article className="profile-post-detail">
          <header className="profile-post-detail__header">
            <div><span className={`profile-post-status profile-post-status--${status.tone}`}>{status.label}</span><time dateTime={detail.createdAt}>{formatProfilePostDate(detail.createdAt)}</time><h1>Chi tiết bài viết</h1></div>
            <div className="profile-post-detail__actions"><button onClick={startEditing} type="button"><ProfileIcon name="edit" size={15} /> Chỉnh sửa</button><Link to="/my-posts">Quay lại danh sách</Link></div>
          </header>
          {saveMessage && <p className="profile-message profile-message--success profile-post-detail__message" role="status">{saveMessage}</p>}
          {editing ? (
            <PostEditForm
              content={editContent}
              detail={detail}
              onCancel={cancelEditing}
              onChangeContent={setEditContent}
              onChangeVisibility={setEditVisibility}
              onSave={(attachments) => savePost(false, attachments)}
              onSubmitForReview={(attachments) => savePost(true, attachments)}
              saveError={saveError}
              saving={saving}
              visibility={editVisibility}
            />
          ) : <div className="profile-post-detail__content"><p>{detail.content || 'Bài viết không có nội dung chữ.'}</p></div>}
          {status.reason && <section className="profile-post-detail__reason"><strong>Lý do từ chối</strong><p>{status.reason}</p></section>}
          {!editing && detail.images?.length > 0 && <div className="profile-post-detail__images">{detail.images.map((image) => <img alt="Ảnh trong bài viết" key={image.id} src={image.imageUrl} />)}</div>}
          {!editing && detail.documents?.length > 0 && <section className="profile-post-detail__documents"><h2>Tài liệu đính kèm</h2>{detail.documents.map((document) => <Link key={document.id} to={`/documents/${document.id}`}><strong>{document.title || document.fileName}</strong><span>{document.fileType || 'Tài liệu'} · Mở tài liệu</span></Link>)}</section>}
          {!editing && detail.versions?.length > 0 && <section className="profile-post-detail__versions"><h2>Các phiên bản</h2>{detail.versions.map((version) => <div key={version.id} className={version.id === detail.versionId ? 'is-current' : ''}><div><strong>Phiên bản {version.versionNumber}</strong><span className={`profile-post-version-status profile-post-version-status--${String(version.status || '').toLowerCase()}`}>{getPostVersionLabel(version.status)}</span></div><time dateTime={version.updatedAt || version.createdAt}>{formatProfilePostDate(version.updatedAt || version.createdAt)}</time>{version.rejectionReason && <p>{version.rejectionReason}</p>}</div>)}</section>}
          {!editing && detail.history?.length > 0 && <section className="profile-post-detail__history"><h2>Lịch sử kiểm duyệt</h2>{detail.history.map((item) => <div key={item.id}><strong>{item.action === 'APPROVED' ? 'Đã duyệt' : item.action === 'REJECTED' ? 'Bị từ chối' : item.action}</strong><time dateTime={item.createdAt}>{formatProfilePostDate(item.createdAt)}</time>{item.reason && <p>{item.reason}</p>}</div>)}</section>}
        </article>
      )}
    </ProfileShell>
  )
}

function PostEditForm({ detail, content, visibility, saving, saveError, onChangeContent, onChangeVisibility, onCancel, onSave, onSubmitForReview }) {
  const previewUrls = useRef(new Set())
  const [images, setImages] = useState(() => (detail.images || []).map((image, index) => ({
    kind: 'existing',
    id: image.id,
    imageUrl: image.imageUrl,
    label: `Ảnh ${index + 1}`,
  })))
  const [documents, setDocuments] = useState(() => (detail.documents || []).map((document) => ({ ...document, kind: 'existing' })))
  const [catalog, setCatalog] = useState([])
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [attachmentError, setAttachmentError] = useState('')

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL?.(url))
    previewUrls.current.clear()
  }, [])

  useEffect(() => {
    let active = true
    getAcademicCatalog()
      .then((response) => {
        if (!active) return
        const nextCatalog = Array.isArray(response.result) ? response.result : []
        setCatalog(nextCatalog)
        if (!nextCatalog.length) setCatalogError('Danh mục khoa/ngành hiện chưa có dữ liệu.')
      })
      .catch((error) => active && setCatalogError(error.message || 'Không thể tải danh mục khoa/ngành.'))
      .finally(() => active && setCatalogLoading(false))
    return () => { active = false }
  }, [])

  const makeImage = (file) => {
    const url = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
    if (url) previewUrls.current.add(url)
    return {
      kind: 'new',
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${file.name}-${file.lastModified}-${Math.random()}`,
      file,
      imageUrl: url,
      label: file.name,
    }
  }

  const addImages = (event) => {
    const selected = Array.from(event.target.files || [])
    if (selected.length) {
      setAttachmentError('')
      setImages((current) => [...current, ...selected.map(makeImage)])
    }
    event.target.value = ''
  }

  const replaceImage = (imageId, event) => {
    const [file] = Array.from(event.target.files || [])
    if (!file) return
    const next = makeImage(file)
    setImages((current) => current.map((image) => {
      if (image.id !== imageId) return image
      if (image.kind === 'new' && image.imageUrl) {
        URL.revokeObjectURL?.(image.imageUrl)
        previewUrls.current.delete(image.imageUrl)
      }
      return next
    }))
    event.target.value = ''
  }

  const removeImage = (imageId) => setImages((current) => current.filter((image) => {
    if (image.id !== imageId) return true
    if (image.kind === 'new' && image.imageUrl) {
      URL.revokeObjectURL?.(image.imageUrl)
      previewUrls.current.delete(image.imageUrl)
    }
    return false
  }))

  const addDocumentCard = () => setDocuments((current) => [...current, {
    kind: 'new',
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `document-${Date.now()}-${Math.random()}`,
    file: null,
    title: '',
    description: '',
    documentType: 'LECTURE_NOTE',
    semester: 'FIRST',
    academicYear: getAcademicYearOptions()[0],
    facultyId: '',
    majorId: '',
    subjectId: '',
  }])

  const updateDocument = (documentId, changes) => setDocuments((current) => current.map((document) => document.id === documentId ? { ...document, ...changes } : document))
  const chooseDocumentFile = (documentId, event) => {
    const [file] = Array.from(event.target.files || [])
    if (file) updateDocument(documentId, { file })
    event.target.value = ''
  }
  const removeDocument = (documentId) => setDocuments((current) => current.filter((document) => document.id !== documentId))
  const hasContent = Boolean(content.trim() || images.length || documents.length)

  const submit = (event, submitForReview = false) => {
    event.preventDefault()
    if (!hasContent || saving) return
    setAttachmentError('')
    const action = submitForReview ? onSubmitForReview : onSave
    action({ images, documents })
  }

  return (
    <form className="post-edit-form" onSubmit={(event) => submit(event, false)}>
      <div className="post-edit-form__main">
        <section className="post-edit-card post-edit-card--content">
          <div className="post-edit-card__heading"><span className="post-edit-card__icon post-edit-card__icon--blue"><ProfileIcon name="edit" size={19} /></span><div><h2>Nội dung bài viết</h2><p>Chỉnh sửa nội dung và phạm vi hiển thị.</p></div></div>
          <label className="post-edit-field"><span>Nội dung</span><textarea maxLength="10000" onChange={(event) => onChangeContent(event.target.value)} placeholder="Bạn muốn chia sẻ điều gì?" rows="7" value={content} /></label>
          <div className="post-edit-field"><span>Phạm vi hiển thị</span><select onChange={(event) => onChangeVisibility(event.target.value)} value={visibility}><option value="PUBLIC">Công khai sinh viên</option><option value="PRIVATE">Chỉ mình tôi</option></select></div>
          <p className="post-edit-note">Tài liệu và hình ảnh hiện tại sẽ được giữ nguyên cho đến khi bạn thay đổi ở các mục bên dưới.{visibility === 'PRIVATE' ? ' Bài viết riêng tư được lưu ngay, không cần kiểm duyệt.' : ' Phiên bản công khai mới sẽ chờ duyệt riêng.'}</p>
        </section>

        <section className="post-edit-card" aria-labelledby="post-edit-images-title">
          <div className="post-edit-card__heading"><span className="post-edit-card__icon post-edit-card__icon--green"><ProfileIcon name="camera" size={19} /></span><div><h2 id="post-edit-images-title">Ảnh và video</h2><p>Ảnh mới được tải trực tiếp từ thiết bị của bạn.</p></div><span className="post-edit-count">{images.length} ảnh</span></div>
          <div className="post-edit-image-grid">
            {images.map((image, index) => <figure className="post-edit-image" key={image.id}><img alt={image.label || `Ảnh ${index + 1}`} src={image.imageUrl} /><div className="post-edit-image__actions"><label title="Thay ảnh"><ProfileIcon name="edit" size={14} /><input accept="image/jpeg,image/png,image/webp" aria-label={`Thay ảnh ${index + 1}`} onChange={(event) => replaceImage(image.id, event)} type="file" /></label><button aria-label={`Xóa ảnh ${index + 1}`} onClick={() => removeImage(image.id)} type="button"><ProfileIcon name="trash" size={14} /></button></div><figcaption>{image.kind === 'existing' ? `Ảnh ${index + 1}` : image.file?.name}</figcaption></figure>)}
            <label className="post-edit-image-add"><ProfileIcon name="plus" size={22} /><strong>Thêm ảnh mới</strong><small>JPG, PNG hoặc WEBP</small><input accept="image/jpeg,image/png,image/webp" aria-label="Thêm ảnh vào bài viết" multiple onChange={addImages} type="file" /></label>
          </div>
        </section>

        <section className="post-edit-card" aria-labelledby="post-edit-documents-title">
          <div className="post-edit-card__heading"><span className="post-edit-card__icon post-edit-card__icon--violet"><ProfileIcon name="folder" size={19} /></span><div><h2 id="post-edit-documents-title">Tài liệu đính kèm</h2><p>Mỗi thẻ bên dưới là một tệp mới tải lên từ thiết bị của bạn.</p></div><span className="post-edit-count">{documents.length} tài liệu</span></div>
          {documents.length > 0 ? <div className="post-edit-document-list">{documents.map((document, index) => {
            if (document.kind === 'existing') {
              return <div className="post-edit-document" key={document.id}><span className="post-edit-document__type">{String(document.fileType || 'FILE').slice(0, 5)}</span><div><strong>{document.title || document.fileName || 'Tài liệu học tập'}</strong><small>{document.fileName || document.subjectName || 'Tài liệu hiện tại'}</small></div><Link to={`/documents/${document.id}`} target="_blank">Xem</Link><button aria-label={`Xóa tài liệu ${document.title || document.fileName || ''}`} onClick={() => removeDocument(document.id)} type="button"><ProfileIcon name="trash" size={15} /></button></div>
            }
            const faculty = catalog.find((item) => String(item.id) === String(document.facultyId))
            const majors = faculty?.majors || []
            const major = majors.find((item) => String(item.id) === String(document.majorId))
            const subjects = major?.subjects || []
            return <article className="post-edit-new-document" key={document.id}>
              <header><div><span className="post-edit-document__type post-edit-document__type--new">NEW</span><div><strong>Tài liệu mới {index + 1}</strong><small>Chưa tải lên máy chủ</small></div></div><button aria-label={`Xóa thẻ tài liệu mới ${index + 1}`} onClick={() => removeDocument(document.id)} type="button"><ProfileIcon name="trash" size={15} /></button></header>
              <label className="post-edit-file-drop"><ProfileIcon name="file" size={20} /><span><strong>{document.file ? document.file.name : 'Chọn tệp tài liệu mới'}</strong><small>{document.file ? `${formatProfileFileSize(document.file.size)} · Sẵn sàng tải lên` : 'PDF, DOCX, PPTX, XLSX, TXT hoặc ZIP'}</small></span><input accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.txt" aria-label={`Chọn tệp cho tài liệu mới ${index + 1}`} onChange={(event) => chooseDocumentFile(document.id, event)} type="file" /></label>
              <div className="post-edit-document-fields"><label><span>Tiêu đề tài liệu</span><input onChange={(event) => updateDocument(document.id, { title: event.target.value })} placeholder="Nhập tiêu đề" value={document.title} /></label><label><span>Loại tài liệu</span><select onChange={(event) => updateDocument(document.id, { documentType: event.target.value })} value={document.documentType}>{documentTypeOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select></label><label><span>Khoa</span><select disabled={catalogLoading || Boolean(catalogError)} onChange={(event) => updateDocument(document.id, { facultyId: event.target.value, majorId: '', subjectId: '' })} value={document.facultyId}><option value="">{catalogLoading ? 'Đang tải khoa…' : 'Chọn khoa'}</option>{catalog.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label><span>Ngành</span><select disabled={!document.facultyId || Boolean(catalogError)} onChange={(event) => updateDocument(document.id, { majorId: event.target.value, subjectId: '' })} value={document.majorId}><option value="">Chọn ngành</option>{majors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label><span>Môn học</span><select disabled={!document.majorId || Boolean(catalogError)} onChange={(event) => updateDocument(document.id, { subjectId: event.target.value })} value={document.subjectId}><option value="">Chọn môn học</option>{subjects.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}</select></label><label><span>Năm học</span><select onChange={(event) => updateDocument(document.id, { academicYear: event.target.value })} value={document.academicYear}><option value="">Chọn năm học</option>{getAcademicYearOptions().map((year) => <option key={year} value={year}>{year.replace('-', '–')}</option>)}</select></label><label><span>Học kỳ</span><select onChange={(event) => updateDocument(document.id, { semester: event.target.value })} value={document.semester}><option value="FIRST">Học kỳ 1</option><option value="SECOND">Học kỳ 2</option><option value="SUMMER">Học kỳ hè</option></select></label></div>
              {catalogError && <p className="post-edit-inline-error" role="alert">{catalogError} Hãy tải lại trang để chọn đúng dữ liệu.</p>}
            </article>
          })}</div> : <div className="post-edit-empty-attachment"><ProfileIcon name="folder" size={22} /><span>Chưa có tài liệu nào được đính kèm.</span></div>}
          <button className="post-edit-add-document" onClick={addDocumentCard} type="button"><ProfileIcon name="plus" size={16} /> Thêm tài liệu mới</button>
          <div className="post-edit-document-help"><span>Tài liệu mới sẽ được tải lên kho và chuyển sang bước quét/kiểm duyệt.</span></div>
        </section>

        {attachmentError && <p className="post-edit-error" role="alert">{attachmentError}</p>}
        {saveError && <p className="post-edit-error" role="alert">{saveError}</p>}
        <div className="post-edit-actions"><button className="post-edit-button post-edit-button--ghost" disabled={saving} onClick={onCancel} type="button">Hủy</button><button className="post-edit-button post-edit-button--secondary" disabled={!hasContent || saving} type="submit">{saving ? 'Đang lưu…' : visibility === 'PRIVATE' ? 'Lưu bài viết' : 'Lưu bản nháp'}</button>{visibility !== 'PRIVATE' && <button className="post-edit-button post-edit-button--primary" disabled={!hasContent || saving} onClick={(event) => submit(event, true)} type="button">{saving ? 'Đang gửi…' : 'Lưu và gửi duyệt'}</button>}</div>
      </div>
      <aside className="post-edit-form__aside"><div className="post-edit-summary"><span className="post-edit-summary__label">TÓM TẮT THAY ĐỔI</span><strong>{images.length + documents.length} tệp đính kèm</strong><span>{images.length} ảnh · {documents.length} tài liệu</span><hr /><small>Thay đổi ảnh hoặc tài liệu sẽ tạo phiên bản mới của bài viết. Nội dung công khai sẽ được gửi kiểm duyệt lại.</small></div><div className="post-edit-tip"><ProfileIcon name="info" size={17} /><div><strong>Gợi ý</strong><p>Giữ ảnh rõ nét và chọn tài liệu đúng môn học để người xem dễ tìm thấy nội dung.</p></div></div></aside>
    </form>
  )
}

function getMyPostStatus(post) {
  if (post.visibility === 'PRIVATE' && post.versionStatus === 'APPROVED') return { key: 'private', tone: 'private', label: 'Riêng tư' }
  if (post.versionStatus === 'REJECTED') return { key: 'rejected', tone: 'rejected', label: 'Bị từ chối', reason: post.rejectionReason }
  if (post.versionStatus === 'PENDING') return { key: 'pending', tone: 'pending', label: 'Chờ duyệt' }
  if (post.postStatus === 'PUBLISHED' && post.versionStatus === 'APPROVED') return { key: 'published', tone: 'published', label: 'Đã đăng' }
  if (post.postStatus === 'HIDDEN') return { key: 'hidden', tone: 'hidden', label: 'Đã ẩn' }
  return { key: 'draft', tone: 'draft', label: 'Bản nháp' }
}

function getPostVersionLabel(status) {
  if (status === 'APPROVED') return 'Đã duyệt'
  if (status === 'PENDING') return 'Chờ duyệt'
  if (status === 'REJECTED') return 'Bị từ chối'
  if (status === 'CANCELLED') return 'Đã hủy'
  return 'Bản nháp'
}

function formatProfilePostDate(value) {
  if (!value) return 'Chưa xác định'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Chưa xác định'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function formatProfileFileSize(size) {
  if (!size) return '0 B'
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`
  if (size >= 1024) return `${Math.round(size / 1024)} KB`
  return `${size} B`
}

function SectionHeader({ icon, title, subtitle, trailing }) {
  return (
    <header className="profile-form-section__header">
      <span><ProfileIcon name={icon} size={19} /></span>
      <div><h2>{title}</h2><p>{subtitle}</p></div>
      {trailing}
    </header>
  )
}

function ProfileField({ label, icon, children, note, className = '' }) {
  return (
    <label className={`profile-form-field ${className}`}>
      <span>{label}</span>
      <span className="profile-form-field__control">
        {icon && <ProfileIcon name={icon} size={16} />}
        {children}
      </span>
      {note && <small>{note}</small>}
    </label>
  )
}

export function EditProfilePage({ authenticated = false, onLogout = () => {} }) {
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY_PROFILE)
  const [faculties, setFaculties] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState('')
  const [avatarError, setAvatarError] = useState('')
  const [coverFile, setCoverFile] = useState(null)
  const [coverPreview, setCoverPreview] = useState('')
  const [coverRemoved, setCoverRemoved] = useState(false)
  const [coverError, setCoverError] = useState('')

  const availableMajors = useMemo(
    () => faculties.find((faculty) => String(faculty.id) === form.facultyId)?.majors || [],
    [faculties, form.facultyId],
  )

  useEffect(() => {
    let active = true
    Promise.all([getMyProfile(), getAcademicCatalog()])
      .then(([profileResponse, catalogResponse]) => {
        if (!active) return
        const profile = profileResponse.result
        setFaculties(catalogResponse.result || [])
        setForm({
          userId: profile.userId || '',
          fullName: profile.fullName || '',
          email: profile.email || '',
          phone: profile.phone || '',
          bio: profile.bio || '',
          cohort: profile.cohort || '',
          avatarUrl: profile.avatarUrl || '',
          coverUrl: profile.coverUrl || '',
          facultyId: profile.facultyId ? String(profile.facultyId) : '',
          majorId: profile.majorId ? String(profile.majorId) : '',
          showEmailPublic: Boolean(profile.showEmailPublic),
          showPhonePublic: Boolean(profile.showPhonePublic),
          messagePermission: profile.messagePermission || 'EVERYONE',
        })
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Không thể tải thông tin cá nhân.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [])

  useEffect(() => () => {
    if (avatarPreview.startsWith('blob:')) URL.revokeObjectURL(avatarPreview)
  }, [avatarPreview])

  useEffect(() => () => {
    if (coverPreview.startsWith('blob:')) URL.revokeObjectURL(coverPreview)
  }, [coverPreview])

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  const updateToggle = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.checked }))
  }

  const handleFacultyChange = (event) => {
    const facultyId = event.target.value
    const firstMajor = faculties.find((faculty) => String(faculty.id) === facultyId)?.majors?.[0]
    setForm((current) => ({
      ...current,
      facultyId,
      majorId: firstMajor ? String(firstMajor.id) : '',
    }))
  }

  const handleAvatarChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAvatarError('Vui lòng chọn ảnh JPG, PNG hoặc WEBP.')
      setAvatarFile(null)
      setAvatarPreview('')
      event.target.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Ảnh đại diện không được vượt quá 5 MB.')
      setAvatarFile(null)
      setAvatarPreview('')
      event.target.value = ''
      return
    }
    setAvatarError('')
    setAvatarFile(file)
    setAvatarPreview(typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '')
  }

  const handleCoverChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setCoverError('Vui lòng chọn ảnh bìa JPG, PNG hoặc WEBP.')
      setCoverFile(null)
      setCoverPreview('')
      event.target.value = ''
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setCoverError('Ảnh bìa không được vượt quá 8 MB.')
      setCoverFile(null)
      setCoverPreview('')
      event.target.value = ''
      return
    }
    setCoverError('')
    setCoverRemoved(false)
    setCoverFile(file)
    setCoverPreview(typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await updateMyProfile({
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        bio: form.bio.trim(),
        cohort: form.cohort.trim(),
        facultyId: form.facultyId || null,
        majorId: form.majorId || null,
        showEmailPublic: Boolean(form.showEmailPublic),
        showPhonePublic: Boolean(form.showPhonePublic),
        messagePermission: form.messagePermission || 'EVERYONE',
      })
      if (avatarFile) await uploadMyAvatar(avatarFile)
      if (coverFile) await uploadMyCover(coverFile)
      else if (coverRemoved && form.coverUrl) await deleteMyCover()
      navigate('/profile', { replace: true, state: { profileUpdated: true } })
    } catch (requestError) {
      setError(requestError.message || 'Không thể lưu thay đổi. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  const activeCoverUrl = coverRemoved ? '' : (coverPreview || form.coverUrl)

  return (
    <ProfileShell authenticated={authenticated} editMode onLogout={onLogout}>
      <div className="profile-edit-heading">
        <div>
          <h1>Chỉnh sửa hồ sơ cá nhân</h1>
        </div>
      </div>

      {loading ? (
        <div className="profile-state" role="status">Đang tải thông tin cá nhân…</div>
      ) : (
        <form className="profile-edit-form" onSubmit={handleSubmit}>
          {error && <p className="profile-message profile-message--error" role="alert">{error}</p>}

          <section className="profile-form-section profile-avatar-section">
            <SectionHeader icon="camera" title="Ảnh đại diện" subtitle="Ảnh vuông sẽ hiển thị đẹp nhất trên hồ sơ." />
            <div className="profile-avatar-editor">
              <ProfileAvatar className="profile-avatar--editor" previewUrl={avatarPreview} profile={form} />
              <div>
                <strong>Cập nhật ảnh đại diện</strong>
                <p>Chọn ảnh JPG, PNG hoặc WEBP, dung lượng tối đa 5 MB.</p>
                <label className="profile-avatar-picker" htmlFor="profile-avatar-input"><ProfileIcon name="camera" size={17} /> Chọn ảnh mới</label>
                <input accept="image/jpeg,image/png,image/webp" id="profile-avatar-input" onChange={handleAvatarChange} type="file" />
                {avatarError && <small role="alert">{avatarError}</small>}
              </div>
            </div>
          </section>

          <section className="profile-form-section profile-cover-section">
            <SectionHeader icon="camera" title="Ảnh bìa hồ sơ" subtitle="Hiển thị ở đầu trang cá nhân công khai (JPG, PNG, WEBP tối đa 8 MB)." />
            <div
              className="profile-cover-preview"
              style={activeCoverUrl ? { backgroundImage: `url(${activeCoverUrl})` } : undefined}
            >
              {!activeCoverUrl && <span>Chưa có ảnh bìa</span>}
            </div>
            <div className="profile-cover-actions">
              <label className="profile-avatar-picker" htmlFor="profile-cover-input">
                <ProfileIcon name="camera" size={17} /> Chọn ảnh bìa
              </label>
              <input accept="image/jpeg,image/png,image/webp" id="profile-cover-input" onChange={handleCoverChange} type="file" />
              {activeCoverUrl && (
                <button
                  type="button"
                  className="profile-cover-remove"
                  onClick={() => {
                    setCoverFile(null)
                    setCoverPreview('')
                    setCoverRemoved(true)
                  }}
                >
                  <ProfileIcon name="trash" size={16} /> Gỡ ảnh bìa
                </button>
              )}
              {coverError && <small role="alert">{coverError}</small>}
            </div>
          </section>

          <section className="profile-form-section">
            <SectionHeader icon="graduation" title="Thông tin học vấn" />
            <div className="profile-form-grid">
              <ProfileField label="Khoa / Viện đào tạo">
                <select onChange={handleFacultyChange} value={form.facultyId}>
                  <option value="">Chưa cập nhật</option>
                  {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
                </select>
              </ProfileField>
              <ProfileField label="Chuyên ngành đào tạo">
                <select disabled={!form.facultyId} onChange={updateField('majorId')} value={form.majorId}>
                  <option value="">Chưa cập nhật</option>
                  {availableMajors.map((major) => <option key={major.id} value={major.id}>{major.name}</option>)}
                </select>
              </ProfileField>
              <ProfileField label="Khóa / Niên khóa" icon="calendar">
                <input maxLength="50" onChange={updateField('cohort')} placeholder="Ví dụ: K22, K2023" value={form.cohort} />
              </ProfileField>
            </div>
          </section>

          <section className="profile-form-section">
            <SectionHeader icon="user" title="Thông tin cá nhân & Giới thiệu" />
            <div className="profile-form-grid">
              <ProfileField label="Họ và tên hiển thị" icon="user"><input maxLength="100" onChange={updateField('fullName')} required value={form.fullName} /></ProfileField>
              <ProfileField label="Email" icon="mail"><input disabled value={form.email} /></ProfileField>
              <ProfileField label="Số điện thoại liên hệ" icon="phone"><input maxLength="20" onChange={updateField('phone')} value={form.phone} /></ProfileField>
              <ProfileField className="profile-form-field--wide" label="Giới thiệu bản thân (Bio)"><textarea maxLength="1000" onChange={updateField('bio')} rows="4" value={form.bio} /></ProfileField>
            </div>
          </section>

          <section className="profile-form-section">
            <SectionHeader icon="lock" title="Quyền riêng tư hồ sơ" subtitle="Kiểm soát thông tin hiển thị trên trang cá nhân công khai." />
            <div className="profile-privacy-options">
              <label className="profile-privacy-checkbox">
                <input type="checkbox" checked={Boolean(form.showEmailPublic)} onChange={updateToggle('showEmailPublic')} />
                <span>Hiển thị email sinh viên trên trang cá nhân công khai</span>
              </label>
              <label className="profile-privacy-checkbox">
                <input type="checkbox" checked={Boolean(form.showPhonePublic)} onChange={updateToggle('showPhonePublic')} />
                <span>Hiển thị số điện thoại trên trang cá nhân công khai</span>
              </label>
              <ProfileField label="Ai có thể nhắn tin cho bạn">
                <select value={form.messagePermission} onChange={updateField('messagePermission')}>
                  <option value="EVERYONE">Mọi thành viên EduShare</option>
                  <option value="FRIENDS_ONLY">Chỉ bạn bè</option>
                </select>
              </ProfileField>
            </div>
          </section>

          <div className="profile-form-actions">
            <p><ProfileIcon name="info" size={16} /> Thay đổi sẽ hiển thị ngay trên hồ sơ cá nhân.</p>
            <button className="profile-form-actions__cancel" disabled={submitting} onClick={() => navigate('/profile')} type="button">Hủy bỏ</button>
            <button disabled={submitting} type="submit"><ProfileIcon name="save" size={16} /> {submitting ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
          </div>
        </form>
      )}
    </ProfileShell>
  )
}
