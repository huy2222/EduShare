import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import { getAcademicCatalog } from '../services/academicApi'
import { getMyProfile, updateMyProfile, uploadMyAvatar } from '../services/profileApi'
import { getMyPostDetail, getMyPosts, submitMyPostForReview, updateMyPost } from '../services/postApi'
import '../styles/profile.css'

const sidebarItems = [
  { icon: 'user', label: 'Hồ sơ cá nhân', href: '/profile', key: 'profile' },
  { icon: 'post', label: 'Bài viết của tôi', href: '/my-posts', key: 'posts' },
  { icon: 'folder', label: 'Tài liệu của tôi', href: '/my-documents', key: 'documents' },
  { icon: 'bookmark', label: 'Tài liệu yêu thích', href: '/favorites', key: 'favorites' },
  { icon: 'download', label: 'Lịch sử tải xuống', href: '/downloads', key: 'downloads' },
  { icon: 'bell', label: 'Thông báo', href: '/notifications', key: 'notifications' },
]

const EMPTY_PROFILE = {
  fullName: '',
  email: '',
  phone: '',
  bio: '',
  avatarUrl: '',
  facultyId: '',
  majorId: '',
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
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    building: <><path d="M3 21h18M5 21V7l7-4 7 4v14" /><path d="M9 10h1M14 10h1M9 14h1M14 14h1" /></>,
    graduation: <><path d="m2 8 10-5 10 5-10 5Z" /><path d="M6 10v5c3 3 9 3 12 0v-5" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
    save: <><path d="M5 3h12l2 2v16H5Z" /><path d="M8 3v6h8V3M8 21v-7h8v7" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    phone: <path d="M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z" />,
    camera: <><path d="M14.5 4 16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l1.5-3Z" /><circle cx="12" cy="13" r="3" /></>,
    link: <><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2" /><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2" /></>,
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
      <p>WORKSPACE</p>
      <nav aria-label="Không gian cá nhân">
        {sidebarItems.map((item) => (
          <Link className={active === item.key ? 'profile-sidebar__active' : ''} to={item.href} key={item.key}>
            <ProfileIcon name={item.icon} size={22} />
            {item.label}
          </Link>
        ))}
      </nav>
      {editMode && (
        <div className="profile-contributor">
          <span><ProfileIcon name="graduation" size={18} /></span>
          <div><strong>Cộng tác viên học tập</strong><small>Đã đóng góp 14 tài liệu</small></div>
        </div>
      )}
    </aside>
  )
}

export function ProfileShell({ authenticated, onLogout, activeSidebar = 'profile', editMode = false, children }) {
  const [searchInput, setSearchInput] = useState('')

  return (
    <div className="profile-page">
      <HomeHeader
        activePage=""
        authenticated={authenticated}
        onLogout={onLogout}
        onSearchChange={(event) => setSearchInput(event.target.value)}
        onSearchSubmit={(event) => event.preventDefault()}
        searchInput={searchInput}
      />
      <main className="profile-main">
        <ProfileSidebar active={activeSidebar} editMode={editMode} />
        <div className="profile-content">{children}</div>
      </main>
      <footer className="profile-footer">© 2024 EduShare Platform. All rights reserved.</footer>
    </div>
  )
}

export function ProfilePage({ authenticated = false, onLogout = () => {} }) {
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
    <ProfileShell authenticated={authenticated} onLogout={onLogout}>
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
            <div className="profile-overview-card__body">
              <ProfileAvatar className="profile-avatar--hero" profile={profile} />
              <div className="profile-overview-card__identity">
                <div className="profile-name-row"><h1>{profile.fullName}</h1></div>
                <p className="profile-email"><ProfileIcon name="mail" size={16} /> {profile.email}</p>
                <div className="profile-education-grid">
                  <div><span><ProfileIcon name="building" size={18} /></span><small>Khoa</small><strong>{profile.facultyName || 'Chưa cập nhật'}</strong></div>
                  <div><span><ProfileIcon name="graduation" size={18} /></span><small>Chuyên ngành</small><strong>{profile.majorName || 'Chưa cập nhật'}</strong></div>
                </div>
                <p className="profile-meta"><ProfileIcon name="calendar" size={15} /> Tham gia: {joinedAt}</p>
              </div>
              <div className="profile-overview-card__actions">
                <Link to="/profile/edit"><ProfileIcon name="edit" size={17} /> Chỉnh sửa hồ sơ</Link>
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
  const [posts, setPosts] = useState([])
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('newest')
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

  return (
    <>
      <section className="profile-posts-heading">
        <div>
          <h1>Bài viết của tôi</h1>
          <p>Quản lý bài viết đã đăng và theo dõi trạng thái kiểm duyệt.</p>
        </div>
          <Link className="profile-posts-heading__action" to="/feed">Tạo bài viết</Link>
      </section>

      <section className="profile-post-stats" aria-label="Thống kê bài viết">
        <article><strong>{posts.length}</strong><span>Tổng bài viết</span></article>
        <article><strong>{countFor('published')}</strong><span>Đã đăng</span></article>
        <article><strong>{countFor('pending')}</strong><span>Chờ duyệt</span></article>
        <article><strong>{countFor('rejected')}</strong><span>Bị từ chối</span></article>
      </section>

      <section className="profile-posts-section" aria-labelledby="my-posts-title">
        <header className="profile-posts-section__header">
          <div><h2 id="my-posts-title">Danh sách bài viết</h2><p>{!loading && !error ? `${posts.length} bài viết đã tạo` : 'Theo dõi các bài viết đã đăng.'}</p></div>
        </header>
        <div className="profile-posts-toolbar">
          <div className="profile-posts-tabs" role="tablist" aria-label="Lọc bài viết">
            {[['all', 'Tất cả'], ['published', 'Đã đăng'], ['pending', 'Chờ duyệt'], ['rejected', 'Bị từ chối']].map(([key, label]) => (
              <button className={filter === key ? 'is-active' : ''} key={key} onClick={() => setFilter(key)} role="tab" type="button">{label} ({countFor(key)})</button>
            ))}
          </div>
          <div className="profile-posts-controls">
            <label><span className="sr-only">Tìm bài viết</span><input onChange={(event) => setQuery(event.target.value)} placeholder="Tìm bài viết..." type="search" value={query} /></label>
            <select aria-label="Sắp xếp bài viết" onChange={(event) => setSort(event.target.value)} value={sort}><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option></select>
          </div>
        </div>

        {loading && <p className="profile-posts-state">Đang tải bài viết…</p>}
        {!loading && error && <p className="profile-posts-state profile-posts-state--error" role="alert">{error}</p>}
        {!loading && !error && visiblePosts.length === 0 && <p className="profile-posts-state">Bạn chưa có bài viết trong mục này.</p>}
        {!loading && !error && visiblePosts.length > 0 && (
          <div className="profile-post-list">
            {visiblePosts.map((post) => {
              const status = getMyPostStatus(post)
              const content = post.content?.trim() || 'Bài viết có tệp đính kèm.'
              return (
                <article
                  aria-label={`Xem chi tiết bài viết: ${content.slice(0, 80)}`}
                  className="profile-post-row"
                  key={post.id}
                  onClick={() => navigate(`/my-posts/${post.id}`)}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') navigate(`/my-posts/${post.id}`) }}
                  role="link"
                  tabIndex={0}
                >
                  <div className="profile-post-row__main">
                    <div className="profile-post-row__topline"><span className={`profile-post-status profile-post-status--${status.tone}`}>{status.label}</span><time dateTime={post.createdAt}>{formatProfilePostDate(post.createdAt)}</time></div>
                    <p>{content}</p>
                    {status.reason && <small className="profile-post-row__reason">Lý do: {status.reason}</small>}
                  </div>
                  <div className="profile-post-row__meta"><span>{post.imageCount || 0} ảnh · {post.documentCount || 0} tài liệu</span><span>{post.reactions || 0} thích · {post.comments || 0} bình luận</span><b>Xem chi tiết →</b></div>
                </article>
              )
            })}
          </div>
        )}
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

  const savePost = async (submitAfterSave) => {
    setSaving(true)
    setSaveError('')
    setSaveMessage('')
    try {
      await updateMyPost(id, { content: editContent, visibility: editVisibility })
      if (submitAfterSave) await submitMyPostForReview(id)
      await getMyPostDetail(id).then((response) => setDetail(response.result))
      setEditing(false)
      setSaveMessage(submitAfterSave ? 'Phiên bản mới đã được gửi để kiểm duyệt.' : 'Đã lưu phiên bản mới ở dạng bản nháp.')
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
            <section className="profile-post-edit" aria-label="Chỉnh sửa bài viết">
              <label><span>Nội dung bài viết</span><textarea maxLength="10000" onChange={(event) => setEditContent(event.target.value)} rows="8" value={editContent} /></label>
              <label><span>Phạm vi hiển thị</span><select onChange={(event) => setEditVisibility(event.target.value)} value={editVisibility}><option value="PUBLIC">Công khai</option><option value="PRIVATE">Riêng tư</option></select></label>
              <p className="profile-post-edit__note">Tài liệu và hình ảnh hiện tại sẽ được giữ nguyên. Phiên bản đang chỉnh sửa sẽ chờ duyệt riêng.</p>
              {saveError && <p className="profile-message profile-message--error" role="alert">{saveError}</p>}
              <div className="profile-post-edit__actions"><button className="profile-post-edit__cancel" disabled={saving} onClick={cancelEditing} type="button">Hủy</button><button disabled={saving} onClick={() => savePost(false)} type="button">{saving ? 'Đang lưu…' : 'Lưu bản nháp'}</button><button disabled={saving} onClick={() => savePost(true)} type="button">{saving ? 'Đang gửi…' : 'Lưu & gửi duyệt'}</button></div>
            </section>
          ) : <div className="profile-post-detail__content"><p>{detail.content || 'Bài viết không có nội dung chữ.'}</p></div>}
          {status.reason && <section className="profile-post-detail__reason"><strong>Lý do từ chối</strong><p>{status.reason}</p></section>}
          {detail.images?.length > 0 && <div className="profile-post-detail__images">{detail.images.map((image) => <img alt="Ảnh trong bài viết" key={image.id} src={image.imageUrl} />)}</div>}
          {detail.documents?.length > 0 && <section className="profile-post-detail__documents"><h2>Tài liệu đính kèm</h2>{detail.documents.map((document) => <Link key={document.id} to={`/documents/${document.id}`}><strong>{document.title || document.fileName}</strong><span>{document.fileType || 'Tài liệu'} · Mở tài liệu</span></Link>)}</section>}
          {detail.versions?.length > 0 && <section className="profile-post-detail__versions"><h2>Các phiên bản</h2>{detail.versions.map((version) => <div key={version.id} className={version.id === detail.versionId ? 'is-current' : ''}><div><strong>Phiên bản {version.versionNumber}</strong><span className={`profile-post-version-status profile-post-version-status--${String(version.status || '').toLowerCase()}`}>{getPostVersionLabel(version.status)}</span></div><time dateTime={version.updatedAt || version.createdAt}>{formatProfilePostDate(version.updatedAt || version.createdAt)}</time>{version.rejectionReason && <p>{version.rejectionReason}</p>}</div>)}</section>}
          {detail.history?.length > 0 && <section className="profile-post-detail__history"><h2>Lịch sử kiểm duyệt</h2>{detail.history.map((item) => <div key={item.id}><strong>{item.action === 'APPROVED' ? 'Đã duyệt' : item.action === 'REJECTED' ? 'Bị từ chối' : item.action}</strong><time dateTime={item.createdAt}>{formatProfilePostDate(item.createdAt)}</time>{item.reason && <p>{item.reason}</p>}</div>)}</section>}
        </article>
      )}
    </ProfileShell>
  )
}

function getMyPostStatus(post) {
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
          fullName: profile.fullName || '',
          email: profile.email || '',
          phone: profile.phone || '',
          bio: profile.bio || '',
          avatarUrl: profile.avatarUrl || '',
          facultyId: profile.facultyId ? String(profile.facultyId) : '',
          majorId: profile.majorId ? String(profile.majorId) : '',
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

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }))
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

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await updateMyProfile({
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        bio: form.bio.trim(),
        facultyId: form.facultyId || null,
        majorId: form.majorId || null,
      })
      if (avatarFile) await uploadMyAvatar(avatarFile)
      navigate('/profile', { replace: true, state: { profileUpdated: true } })
    } catch (requestError) {
      setError(requestError.message || 'Không thể lưu thay đổi. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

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

          <section className="profile-form-section">
            <SectionHeader icon="graduation" title="Thông tin học vấn"  />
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
