import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import { getFeedPosts, getMyFeedPosts, getPublicPost, getSavedFeedPosts } from '../services/postApi'
import PortalFooter from '../components/PortalFooter'
import Toast, { useToast } from '../components/Toast'
import ReportModal from '../components/ReportModal'
import PostCard from '../components/PostCard'
import PostComposerModal, { FeedComposerBox, submitFeedPost } from '../components/PostComposerModal'
import FriendsPanel from '../components/FriendsPanel'
import MyPostsPanel from '../components/MyPostsPanel'
import UserAvatar from '../components/UserAvatar'
import '../styles/feed.css'
import '../styles/social.css'

function Icon({ name, size = 18 }) {
  const paths = {
    feed: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 8h4M7 12h10M7 16h7" /></>,
    post: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h5M8 17h8" /></>,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
    bookmark: <path d="M6 3h12v18l-6-4-6 4Z" />,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    question: <><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 1 1 5.83 1c0 2-3 2-3 4M12 18h.01" /></>,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  }
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function LeftSidebar({ userName, userAvatarUrl, userSubtitle, activeView }) {
  return (
    <aside className="feed-sidebar feed-sidebar--left" aria-label="Điều hướng bảng tin">
      <Link className="feed-profile-card" to="/profile">
        <UserAvatar name={userName} avatarUrl={userAvatarUrl} online />
        <div className="feed-profile-card__info">
          <strong>{userName}</strong>
          <span className="feed-profile-card__sub">{userSubtitle}</span>
        </div>
      </Link>
      <nav className="feed-side-nav">
        <Link className={activeView === 'all' ? 'is-active' : ''} aria-current={activeView === 'all' ? 'page' : undefined} to="/feed">
          <span className="feed-nav-icon feed-nav-icon--blue"><Icon name="feed" size={17} /></span> Bảng tin chung
        </Link>
        <Link className={activeView === 'friends' ? 'is-active' : ''} aria-current={activeView === 'friends' ? 'page' : undefined} to="/feed?view=friends">
          <span className="feed-nav-icon feed-nav-icon--green"><Icon name="users" size={17} /></span> Bảng tin bạn bè
        </Link>
        <Link className={activeView === 'mine' ? 'is-active' : ''} aria-current={activeView === 'mine' ? 'page' : undefined} to="/feed?view=mine">
          <span className="feed-nav-icon feed-nav-icon--sky"><Icon name="post" size={17} /></span> Bài viết của tôi
        </Link>
        <Link className={activeView === 'saved' ? 'is-active' : ''} aria-current={activeView === 'saved' ? 'page' : undefined} to="/feed?view=saved">
          <span className="feed-nav-icon feed-nav-icon--purple"><Icon name="bookmark" size={17} /></span> Bài viết đã lưu
        </Link>
        <Link className={activeView === 'people' ? 'is-active' : ''} aria-current={activeView === 'people' ? 'page' : undefined} to="/feed?view=people">
          <span className="feed-nav-icon feed-nav-icon--teal"><Icon name="users" size={17} /></span> Bạn bè
        </Link>
        <Link className={activeView === 'manage-posts' ? 'is-active' : ''} aria-current={activeView === 'manage-posts' ? 'page' : undefined} to="/feed?view=manage-posts">
          <span className="feed-nav-icon feed-nav-icon--green"><Icon name="post" size={17} /></span> Quản lý bài viết
        </Link>
      </nav>
      <section className="feed-subjects-card">
        <header><strong>Lối tắt học tập</strong><Link to="/explore">Tất cả</Link></header>
        <div>
          <Link to="/upload">
            <span className="feed-subject-icon feed-subject-icon--blue"><Icon name="plus" size={16} /></span>
            <span><b>Tải tài liệu mới</b><small>Chia sẻ giáo trình, đề thi</small></span>
          </Link>
          <Link to="/subjects?followed=true">
            <span className="feed-subject-icon feed-subject-icon--green"><Icon name="bookmark" size={16} /></span>
            <span><b>Môn đang theo dõi</b><small>Cập nhật tài liệu theo môn</small></span>
          </Link>
        </div>
      </section>
    </aside>
  )
}

function RightSidebar({ posts = [] }) {
  const withDocs = posts.filter((post) => Boolean(post.documents?.length || post.attachment)).length
  const withQuestions = posts.filter((post) => Boolean(post.question)).length
  return (
    <aside className="feed-sidebar feed-sidebar--right" aria-label="Thông tin nổi bật">
      <section className="feed-widget feed-summary-widget">
        <header><h2><Icon name="feed" size={17} /> Tóm tắt bảng tin</h2></header>
        <dl className="feed-summary-list">
          <div><dt>Bài viết</dt><dd className="tabular-nums">{posts.length}</dd></div>
          <div><dt>Có tài liệu</dt><dd className="tabular-nums">{withDocs}</dd></div>
          <div><dt>Câu hỏi</dt><dd className="tabular-nums">{withQuestions}</dd></div>
        </dl>
      </section>
      <section className="feed-widget feed-hot-docs">
        <header><h2><Icon name="file" size={17} /> Lối tắt học tập</h2><Link to="/explore">Mở kho</Link></header>
        <Link to="/explore?documentType=EXAM"><span className="doc-icon doc-icon--red"><Icon name="file" size={18} /></span><span><b>Đề thi &amp; ôn tập</b><small>Tra cứu đề thi đã kiểm duyệt theo môn</small></span></Link>
        <Link to="/explore?documentType=TEXTBOOK"><span className="doc-icon doc-icon--blue"><Icon name="book" size={18} /></span><span><b>Giáo trình &amp; bài giảng</b><small>Tổng hợp học liệu theo khoa và ngành</small></span></Link>
        <Link to="/feed?view=manage-posts"><span className="doc-icon doc-icon--green"><Icon name="post" size={18} /></span><span><b>Trạng thái bài đã đăng</b><small>Theo dõi kiểm duyệt và chỉnh sửa bài viết</small></span></Link>
      </section>
      <section className="feed-widget feed-guide-widget">
        <header><h2><Icon name="question" size={17} /> Quy định đăng bài</h2></header>
        <ul className="feed-guide-list">
          <li>Đính kèm tài liệu cần chọn đúng Khoa, Ngành, Môn học và Học kỳ.</li>
          <li>Bài viết công khai sẽ được kiểm duyệt trước khi hiển thị với cộng đồng.</li>
          <li>Chọn chế độ <strong>Chỉ mình tôi</strong> để lưu ghi chú cá nhân.</li>
        </ul>
      </section>
    </aside>
  )
}

const VALID_FEED_VIEWS = ['all', 'friends', 'mine', 'saved', 'people', 'manage-posts']

export default function FeedPage({ authenticated = false, currentUser, onLogout = () => {}, initialView = null }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { toast, notify, dismiss } = useToast()
  const [searchInput, setSearchInput] = useState('')
  const [activeFilter, setActiveFilter] = useState('all')
  const [feed, setFeed] = useState(null)
  const [feedError, setFeedError] = useState('')
  const [feedReload, setFeedReload] = useState(0)
  const [myPostsRefreshKey, setMyPostsRefreshKey] = useState(0)
  const [composerMode, setComposerMode] = useState(null)
  const [reportingPost, setReportingPost] = useState(null)
  const [reportedPostIds, setReportedPostIds] = useState(() => new Set())
  const userName = currentUser?.fullName || 'Nguyễn Văn An'
  const params = new URLSearchParams(location.search)
  const viewParam = params.get('view')
  const selectedPostId = params.get('postId')
  const activeView = VALID_FEED_VIEWS.includes(viewParam)
    ? viewParam
    : (VALID_FEED_VIEWS.includes(initialView) ? initialView : 'all')
  const isWideWorkspace = activeView === 'people' || activeView === 'manage-posts'

  useEffect(() => {
    if (isWideWorkspace) return undefined
    let active = true
    setFeedError('')
    const request = selectedPostId
      ? getPublicPost(selectedPostId).then((response) => ({ items: response.result ? [response.result] : [] }))
      : (activeView === 'mine'
        ? getMyFeedPosts(0, 10)
        : activeView === 'saved'
          ? getSavedFeedPosts(0, 10)
          : activeView === 'friends'
            ? getFeedPosts(0, 10, { scope: 'friends', authenticated })
            : getFeedPosts(0, 10, { scope: 'all', authenticated })
      ).then((response) => response.result || { items: [] })
    request.then((result) => {
      if (active) setFeed(result)
    }).catch((error) => {
      if (active) setFeedError(error.message || 'Không thể tải bảng tin.')
    })
    return () => { active = false }
  }, [activeView, authenticated, feedReload, isWideWorkspace, selectedPostId])

  const filteredPosts = useMemo(() => {
    const posts = feed?.items || []
    if (activeFilter === 'attachment') return posts.filter((post) => post.documents?.length || post.images?.length)
    if (activeFilter === 'question') return posts.filter((post) => post.question || post.content?.includes('?'))
    return posts
  }, [activeFilter, feed?.items])

  const createPost = async (payload) => {
    const visibilityValue = await submitFeedPost(payload)
    setFeedReload((value) => value + 1)
    setMyPostsRefreshKey((value) => value + 1)
    notify(visibilityValue === 'PRIVATE' ? 'Bài viết riêng tư đã được lưu.' : 'Bài viết đã được gửi kiểm duyệt thành công.')
  }

  const submitSearch = (event) => {
    event.preventDefault()
    if (searchInput.trim()) navigate(`/explore?query=${encodeURIComponent(searchInput.trim())}`)
  }

  const streamLabel = activeView === 'mine'
    ? 'Bài viết của tôi'
    : activeView === 'friends'
      ? 'Bảng tin bạn bè'
      : activeView === 'saved'
        ? 'Bài viết đã lưu'
        : 'Bảng tin học tập'

  return (
    <div className="feed-page">
      <HomeHeader
        activePage="feed"
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
        searchInput={searchInput}
        onSearchChange={(event) => setSearchInput(event.target.value)}
        onSearchSubmit={submitSearch}
      />
      <main id="main-content" className={isWideWorkspace ? 'feed-layout feed-layout--wide' : 'feed-layout'}>
        <LeftSidebar
          activeView={activeView}
          userName={userName}
          userAvatarUrl={currentUser?.avatarUrl}
          userSubtitle={currentUser?.email || 'Thành viên EduShare'}
        />
        {activeView === 'people' ? (
          <section className="feed-workspace-panel" aria-label="Bạn bè và kết nối">
            <FriendsPanel
              authenticated={authenticated}
              currentUser={currentUser}
              embedded
              onNotify={notify}
            />
          </section>
        ) : activeView === 'manage-posts' ? (
          <section className="feed-workspace-panel" aria-label="Quản lý bài viết">
            <MyPostsPanel
              authenticated={authenticated}
              currentUser={currentUser}
              refreshKey={myPostsRefreshKey}
              onCreatePost={() => setComposerMode('post')}
              onNotify={notify}
            />
          </section>
        ) : (
          <>
            <section className="feed-stream" aria-label={streamLabel}>
              <FeedComposerBox userName={userName} userAvatarUrl={currentUser?.avatarUrl} onOpen={setComposerMode} />
              <div className="feed-filters" role="tablist" aria-label="Bộ lọc bài viết">
                {[['all', 'Tất cả thảo luận'], ['attachment', 'Có tài liệu đính kèm'], ['question', 'Có câu hỏi']].map(([value, label]) => (
                  <button
                    className={activeFilter === value ? 'is-active' : ''}
                    onClick={() => setActiveFilter(value)}
                    role="tab"
                    aria-selected={activeFilter === value}
                    type="button"
                    key={value}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {feedError ? (
                <div className="feed-empty feed-empty--error" role="alert">
                  <Icon name="feed" size={28} />
                  <strong>Không thể tải bảng tin</strong>
                  <span>{feedError}</span>
                  <button type="button" onClick={() => setFeedReload((value) => value + 1)}>Thử lại</button>
                </div>
              ) : !feed ? (
                <div className="feed-empty" role="status"><span>Đang tải bài viết…</span></div>
              ) : filteredPosts.length ? filteredPosts.map((post) => (
                <PostCard
                  post={post}
                  authenticated={authenticated}
                  currentUser={currentUser}
                  reported={reportedPostIds.has(post.id)}
                  onReport={setReportingPost}
                  onNotify={(message, isError) => notify(message, isError)}
                  onUnsaved={(postId) => {
                    if (activeView === 'saved') {
                      setFeed((prev) => (prev ? { ...prev, items: (prev.items || []).filter((item) => item.id !== postId) } : prev))
                    }
                  }}
                  onDeleted={(postId) => {
                    setFeed((prev) => (prev ? { ...prev, items: (prev.items || []).filter((item) => item.id !== postId) } : prev))
                    setMyPostsRefreshKey((value) => value + 1)
                  }}
                  onUpdated={({ postId, visibility }) => {
                    if (visibility === 'PRIVATE') {
                      setFeed((prev) => (prev ? { ...prev, items: (prev.items || []).filter((item) => item.id !== postId) } : prev))
                    } else {
                      setFeedReload((value) => value + 1)
                    }
                    setMyPostsRefreshKey((value) => value + 1)
                  }}
                  key={post.id}
                />
              )) : (
                <div className="feed-empty">
                  <Icon name="feed" size={28} />
                  <strong>Chưa có bài viết phù hợp</strong>
                  <span>
                    {activeView === 'friends'
                      ? 'Hãy kết bạn thêm hoặc xem lại bộ lọc.'
                      : activeView === 'saved'
                        ? 'Bạn chưa lưu bài viết nào.'
                        : 'Hãy thử một bộ lọc khác hoặc bắt đầu cuộc thảo luận mới.'}
                  </span>
                </div>
              )}
            </section>
            <RightSidebar posts={feed?.items || []} />
          </>
        )}
      </main>
      <PortalFooter authenticated={authenticated} />
      <PostComposerModal
        mode={composerMode}
        userName={userName}
        userAvatarUrl={currentUser?.avatarUrl}
        onClose={() => setComposerMode(null)}
        onSubmit={createPost}
      />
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
