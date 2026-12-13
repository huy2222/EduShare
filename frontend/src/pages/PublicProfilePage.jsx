import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import PortalFooter from '../components/PortalFooter'
import UserAvatar from '../components/UserAvatar'
import FriendActionButtons from '../components/FriendActionButtons'
import PostCard from '../components/PostCard'
import QuizCard from '../components/QuizCard'
import ReportModal from '../components/ReportModal'
import Toast, { useToast } from '../components/Toast'
import { formatDocumentDate, formatDocumentSize } from '../services/documentDisplay'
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
  }
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  )
}

const PROFILE_TABS = [
  { key: 'posts', label: 'Bài viết' },
  { key: 'documents', label: 'Tài liệu' },
  { key: 'quizzes', label: 'Quiz' },
  { key: 'friends', label: 'Bạn bè' },
  { key: 'about', label: 'Giới thiệu' },
]

export default function PublicProfilePage({ authenticated = false, currentUser, onLogout = () => {} }) {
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
  const [tabLoading, setTabLoading] = useState(false)
  const [tabError, setTabError] = useState('')

  const [reportingPost, setReportingPost] = useState(null)
  const [reportedPostIds, setReportedPostIds] = useState(() => new Set())
  const { toast, notify, dismiss } = useToast()

  const loadProfile = useCallback(async () => {
    if (!targetUserId) {
      setError('Không tìm thấy thông tin người dùng.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const response = await getPublicUserProfile(targetUserId, { authenticated })
      setProfile(response.result)
    } catch (err) {
      setError(err.message || 'Không thể tải hồ sơ người dùng.')
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }, [authenticated, targetUserId])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  useEffect(() => {
    if (!profile || profile.relationshipStatus === 'BLOCKED_BY_ME' || activeTab === 'about') {
      return undefined
    }
    let active = true
    setTabLoading(true)
    setTabError('')
    const request = activeTab === 'posts'
      ? getUserPublicPosts(profile.userId, { page: 0, size: 15, authenticated })
      : activeTab === 'documents'
        ? getUserPublicDocuments(profile.userId, { page: 0, size: 18, authenticated })
        : activeTab === 'quizzes'
          ? getUserPublicQuizzes(profile.userId, { page: 0, size: 18, authenticated })
          : getUserPublicFriends(profile.userId, { page: 0, size: 24, authenticated })

    request
      .then((res) => {
        if (!active) return
        const items = res.result?.items || []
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
  }, [activeTab, authenticated, profile])

  const joinedLabel = profile?.joinedAt
    ? new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric' }).format(new Date(profile.joinedAt))
    : 'Chưa xác định'

  const academicSubtitle = [profile?.facultyName, profile?.majorName, profile?.cohort]
    .filter(Boolean)
    .join(' · ') || 'Thành viên cộng đồng học tập EduShare'

  return (
    <div className="public-profile-page">
      <HomeHeader
        activePage="feed"
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
      />

      <main id="main-content" className="public-profile-layout">
        {loading ? (
          <div className="public-profile-empty" role="status" style={{ gridColumn: '1 / -1' }}>
            Đang tải trang cá nhân…
          </div>
        ) : error ? (
          <div className="public-profile-empty" role="alert" style={{ gridColumn: '1 / -1' }}>
            <strong>Không thể hiển thị hồ sơ</strong>
            <span>{error}</span>
            <button type="button" className="social-btn social-btn--secondary" onClick={loadProfile}>
              Thử lại
            </button>
          </div>
        ) : profile && profile.relationshipStatus === 'BLOCKED_BY_ME' ? (
          <section className="public-profile-hero" style={{ gridColumn: '1 / -1' }}>
            <div className="public-profile-hero__body" style={{ paddingTop: 28 }}>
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
            <section className="public-profile-main">
              <div className="public-profile-hero">
                <div
                  className="public-profile-cover"
                  style={profile.coverUrl
                    ? { backgroundImage: `url(${profile.coverUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : undefined}
                />
                <div className="public-profile-hero__body">
                  <div className="public-profile-avatar-wrap">
                    <UserAvatar name={profile.fullName} avatarUrl={profile.avatarUrl} size="xl" />
                  </div>
                  <div className="public-profile-hero__identity">
                    <h1>{profile.fullName}</h1>
                    <p>{academicSubtitle}</p>
                    <span className="public-profile-hero__stats-inline">
                      <b>{profile.stats?.friendCount ?? 0}</b> bạn bè
                      {profile.stats?.mutualFriendCount > 0 && (
                        <> · <b>{profile.stats.mutualFriendCount}</b> bạn chung</>
                      )}
                    </span>
                  </div>
                  <FriendActionButtons
                    userId={profile.userId}
                    relationshipStatus={profile.relationshipStatus}
                    authenticated={authenticated}
                    showBlock={profile.relationshipStatus !== 'SELF'}
                    onStatusChange={(nextStatus) => {
                      setProfile((prev) => (prev ? { ...prev, relationshipStatus: nextStatus } : prev))
                      if (nextStatus === 'FRIENDS' || nextStatus === 'NONE' || nextStatus === 'BLOCKED_BY_ME') {
                        loadProfile()
                      }
                    }}
                    onNotify={(msg, isErr) => notify(msg, isErr)}
                  />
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
              </div>

              {activeTab === 'posts' && (
                <section className="public-profile-section" id="posts">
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
              )}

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
                    <span className="tabular-nums">{profile.stats?.friendCount ?? friendsData.length} bạn bè</span>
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
                  </header>
                  <div className="public-profile-about-list">
                    <p>{profile.bio || 'Thành viên chưa thêm lời giới thiệu.'}</p>
                    <div><Icon name="building" /> <span>Khoa: {profile.facultyName || 'Chưa cập nhật'}</span></div>
                    <div><Icon name="book" /> <span>Chuyên ngành: {profile.majorName || 'Chưa cập nhật'}</span></div>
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
            </section>

            <aside className="public-profile-aside">
              <section className="public-profile-card" id="about">
                <h2>Giới thiệu</h2>
                <p>{profile.bio || 'Thành viên cộng đồng học tập EduShare.'}</p>
                <div>
                  <span><Icon name="book" size={16} /> {profile.majorName || 'Chưa cập nhật chuyên ngành'}</span>
                  {profile.cohort && <span><Icon name="calendar" size={16} /> Khóa {profile.cohort}</span>}
                  <span><Icon name="calendar" size={16} /> Tham gia từ {joinedLabel}</span>
                  {profile.email && <span><Icon name="mail" size={16} /> {profile.email}</span>}
                  {profile.phone && <span><Icon name="phone" size={16} /> {profile.phone}</span>}
                </div>
              </section>

              <section className="public-profile-card public-profile-card--stats">
                <h2>Hoạt động</h2>
                <div><strong className="tabular-nums">{profile.stats?.postCount ?? 0}</strong><span>Bài viết</span></div>
                <div><strong className="tabular-nums">{profile.stats?.documentCount ?? 0}</strong><span>Tài liệu</span></div>
                <div><strong className="tabular-nums">{profile.stats?.quizCount ?? 0}</strong><span>Quiz</span></div>
              </section>

              <section className="public-profile-card">
                <h2>Môn học quan tâm</h2>
                {profile.followedSubjects?.length ? (
                  <div className="public-profile-tags">
                    {profile.followedSubjects.map((subj) => (
                      <Link key={subj.id} to={`/subjects/${subj.id}`}>
                        {subj.code} · {subj.name}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p>Chưa theo dõi môn học nào.</p>
                )}
              </section>
            </aside>
          </>
        )}
      </main>

      <PortalFooter authenticated={authenticated} />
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
