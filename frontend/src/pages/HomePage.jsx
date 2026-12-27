import { canEnterAdmin } from '../services/adminAccess'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { PublishedDocumentList } from '../components/DocumentCards'
import SubjectCard from '../components/SubjectCard'
import ViewModeToggle from '../components/ViewModeToggle'
import PortalFooter from '../components/PortalFooter'
import Toast, { useToast } from '../components/Toast'
import { BrowseStatus, FollowError } from '../components/BrowseControls'
import useLibraryData from '../hooks/useLibraryData'
import useMediaQuery from '../hooks/useMediaQuery'
import useSubjectFollows from '../hooks/useSubjectFollows'
import { useScrollReveal } from '../hooks/useScrollReveal'
import { getSubjects } from '../services/subjectApi'
import { getAcademicCatalog } from '../services/academicApi'
import { formatDocumentNumber } from '../services/documentDisplay'
import BrandMark from '../components/BrandMark'
import textbookImg from '../assets/categories/textbook.jpg'
import examImg from '../assets/categories/exam.jpg'
import outlineImg from '../assets/categories/outline.jpg'
import projectImg from '../assets/categories/project.jpg'
import '../styles/home.css'
import NotificationBell from '../components/NotificationBell'
import ChatHeaderButton from '../components/ChatHeaderButton'
import UserAvatar from '../components/UserAvatar'

const DOCUMENT_SHELVES = [
  { key: 'TEXTBOOK', label: 'Giáo trình', hint: 'Tài liệu nền tảng theo môn', variant: 'TEXTBOOK', image: textbookImg, alt: 'Chồng sách giáo trình học tập' },
  { key: 'EXAM', label: 'Đề thi', hint: 'Đề giữa kỳ, cuối kỳ và ôn tập', variant: 'EXAM', image: examImg, alt: 'Phiếu làm bài thi và bút chì' },
  { key: 'COURSE_OUTLINE', label: 'Đề cương môn học', hint: 'Tổng hợp nội dung học phần', variant: 'COURSE_OUTLINE', image: outlineImg, alt: 'Sổ ghi chép đề cương môn học trên bàn' },
  { key: 'PROJECT', label: 'Đồ án', hint: 'Báo cáo và bài tập lớn tham khảo', variant: 'PROJECT', image: projectImg, alt: 'Máy tính hiển thị mã nguồn đồ án' },
]

function Icon({ name, size = 16, className = '' }) {
  const paths = {
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4.2-4.2" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14" />
        <path d="m14 7 5 5-5 5" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 4 6v6c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6l-8-3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    folder: <path d="M3 7h6l2 2h10v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />,
    quiz: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M9 9h6M9 13h4M9 17h2" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    logout: (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="m16 17 5-5-5-5" />
        <path d="M21 12H9" />
      </>
    ),
    menu: (
      <>
        <path d="M4 7h16" />
        <path d="M4 12h16" />
        <path d="M4 17h16" />
      </>
    ),
    close: (
      <>
        <path d="m6 6 12 12" />
        <path d="m18 6-12 12" />
      </>
    ),
    down: <path d="m7 10 5 5 5-5" />,
  }

  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      viewBox="0 0 24 24"
      width={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    >
      {paths[name]}
    </svg>
  )
}

function inferActivePage(pathname) {
  if (pathname === '/') return 'home'
  if (pathname.startsWith('/explore') || pathname.startsWith('/documents')) return 'explore'
  if (pathname.startsWith('/subjects')) return 'subjects'
  if (pathname.startsWith('/quizzes') || pathname.startsWith('/my-quizzes')) return 'quizzes'
  if (pathname.startsWith('/friends') || pathname.startsWith('/my-posts') || pathname.startsWith('/feed') || pathname.startsWith('/posts') || pathname.startsWith('/users')) return 'feed'
  if (pathname.startsWith('/upload')) return 'upload'
  return ''
}

export function HomeHeader({
  activePage,
  authenticated,
  currentUser,
  onLogout,
  searchInput,
  onSearchChange,
  onSearchSubmit,
  hideSearch = false,
  loginReturnTo,
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const resolvedActivePage = activePage !== undefined ? activePage : inferActivePage(location.pathname)
  const compact = useMediaQuery('(max-width: 1120px)')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const menuButtonRef = useRef(null)
  const navRef = useRef(null)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [internalSearch, setInternalSearch] = useState('')
  const profileMenuRef = useRef(null)
  const headerSearchRef = useRef(null)

  const controlledSearch = searchInput !== undefined && onSearchChange !== undefined
  const headerQuery = controlledSearch ? searchInput : internalSearch
  const handleHeaderSearchChange = controlledSearch
    ? onSearchChange
    : (event) => setInternalSearch(event.target.value)
  const handleHeaderSearchSubmit = (event) => {
    setMobileMenuOpen(false)
    if (onSearchSubmit) {
      onSearchSubmit(event)
      return
    }
    event.preventDefault()
    const query = headerQuery.trim()
    navigate(query ? `/explore?${new URLSearchParams({ query })}` : '/explore')
  }

  useEffect(() => {
    if (!compact) setMobileMenuOpen(false)
    else if (mobileMenuOpen) {
      navRef.current.scrollTop = 0
      navRef.current.querySelector('a')?.focus({ preventScroll: true })
    }
  }, [compact, mobileMenuOpen])

  useEffect(() => {
    if (!mobileMenuOpen && !profileMenuOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (mobileMenuOpen) menuButtonRef.current?.focus()
        if (profileMenuOpen) profileMenuRef.current?.querySelector('button')?.focus()
        setMobileMenuOpen(false)
        setProfileMenuOpen(false)
      }
    }
    const handlePointerDown = (event) => {
      if (!navRef.current?.contains(event.target) && !menuButtonRef.current?.contains(event.target)) {
        setMobileMenuOpen(false)
      }
      if (profileMenuOpen && profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setProfileMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handlePointerDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handlePointerDown)
    }
  }, [mobileMenuOpen, profileMenuOpen])

  useEffect(() => {
    const handleSearchShortcut = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return
      const searchEl = headerSearchRef.current?.offsetWidth
        ? headerSearchRef.current
        : document.querySelector('main input[type="search"]')
      if (searchEl) {
        event.preventDefault()
        searchEl.focus()
      }
    }
    window.addEventListener('keydown', handleSearchShortcut)
    return () => window.removeEventListener('keydown', handleSearchShortcut)
  }, [])

  const navItems = [
    { key: 'home', label: 'Trang chủ', to: '/' },
    { key: 'explore', label: 'Khám phá tài liệu', to: '/explore' },
    { key: 'subjects', label: 'Môn học', to: '/subjects' },
    { key: 'quizzes', label: 'Trắc nghiệm', to: '/quizzes' },
    { key: 'feed', label: 'Bảng tin', to: '/feed' },
    { key: 'upload', label: 'Tải lên', to: '/upload' },
  ]

  const searchForm = resolvedActivePage !== 'home' && !hideSearch && (
    <form className="home-header__search" role="search" onSubmit={handleHeaderSearchSubmit}>
      <label>
        <span className="sr-only">Tìm kiếm tài liệu hoặc môn học</span>
        <Icon name="search" size={16} />
        <input
          ref={headerSearchRef}
          aria-label="Tìm kiếm tài liệu hoặc môn học"
          onChange={handleHeaderSearchChange}
          placeholder={compact ? 'Tìm tài liệu, môn học' : 'Tìm kiếm…'}
          title="Nhấn / để tìm nhanh"
          type="search"
          enterKeyHint="search"
          value={headerQuery}
        />
      </label>
    </form>
  )

  return (
    <header className="home-header">
      <a className="skip-link" href="#main-content">Chuyển đến nội dung chính</a>
      <div className="home-header__main">
        <div className="home-header__inner">
          <div className="home-header__left">
            <Link className="home-brand" to="/" aria-label="EduShare - Trang chủ">
              <BrandMark horizontal />
            </Link>

            {!compact && searchForm}
          </div>

          <nav
            id="utex-main-nav"
            ref={navRef}
            className={`home-nav${mobileMenuOpen ? ' home-nav--open' : ''}`}
            aria-label="Điều hướng chính"
          >
            {compact && searchForm}
            {navItems.map((item) => (
              <Link
                key={item.key}
                className={`home-nav__link${resolvedActivePage === item.key ? ' home-nav__link--active' : ''}`}
                aria-current={resolvedActivePage === item.key ? 'page' : undefined}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="home-header__actions">
            {authenticated && <ChatHeaderButton currentUser={currentUser} />}
            {authenticated && <NotificationBell />}

            {authenticated ? (
              <div
                ref={profileMenuRef}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setProfileMenuOpen(false)
                }}
                className={`home-profile-menu${profileMenuOpen ? ' home-profile-menu--open' : ''}`}
              >
                <button
                  type="button"
                  className="home-profile"
                  aria-expanded={profileMenuOpen}
                  aria-controls="home-profile-popover"
                  aria-label="Mở trình đơn tài khoản"
                  onClick={() => setProfileMenuOpen((open) => !open)}
                >
                  <UserAvatar
                    name={currentUser?.fullName || 'Sinh viên'}
                    avatarUrl={currentUser?.avatarUrl}
                    size="xs"
                    className="home-profile__avatar-el"
                  />
                  <span className="home-profile__name">{currentUser?.fullName || 'Sinh viên'}</span>
                  <Icon className="home-profile__chevron" name="down" size={14} />
                  <span className="sr-only">Tài khoản</span>
                </button>
                <div id="home-profile-popover" className="home-profile-menu__popover">
                  {canEnterAdmin(currentUser) && (
                    <Link to="/admin" onClick={() => setProfileMenuOpen(false)}>
                      <Icon name="shield" size={15} /> Quản trị hệ thống
                    </Link>
                  )}
                  <Link to="/profile" onClick={() => setProfileMenuOpen(false)}>
                    <Icon name="user" size={15} /> Hồ sơ cá nhân
                  </Link>
                  <Link to="/change-password" onClick={() => setProfileMenuOpen(false)}>
                    <Icon name="lock" size={15} /> Đổi mật khẩu
                  </Link>
                  <span className="home-profile-menu__divider" role="separator" />
                  <Link to="/my-documents" onClick={() => setProfileMenuOpen(false)}>
                    <Icon name="folder" size={15} /> Thư viện cá nhân
                  </Link>
                  <Link to="/my-quizzes" onClick={() => setProfileMenuOpen(false)}>
                    <Icon name="quiz" size={15} /> Quiz của tôi
                  </Link>
                  <span className="home-profile-menu__divider" role="separator" />
                  <button
                    aria-label="Đăng xuất"
                    onClick={() => {
                      setProfileMenuOpen(false)
                      onLogout()
                    }}
                    type="button"
                  >
                    <Icon name="logout" size={15} /> Đăng xuất
                  </button>
                </div>
              </div>
            ) : (
              <div className="home-auth-actions">
                <Link
                  className="home-auth-actions__login"
                  to="/login"
                  state={loginReturnTo ? { returnTo: loginReturnTo } : undefined}
                >
                  Đăng nhập
                </Link>
                <Link className="home-auth-actions__register" to="/register">
                  Đăng ký
                </Link>
              </div>
            )}

            <button
              type="button"
              className="home-header__menu-btn"
              ref={menuButtonRef}
              aria-expanded={mobileMenuOpen}
              aria-controls="utex-main-nav"
              aria-label={mobileMenuOpen ? 'Đóng điều hướng' : 'Mở điều hướng'}
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              <Icon name={mobileMenuOpen ? 'close' : 'menu'} size={18} />
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}

function SectionLink({ to = '/subjects', children }) {
  return (
    <Link className="home-section__link" to={to}>
      <span>{children}</span>
      <Icon name="arrow" size={16} />
    </Link>
  )
}

export default function HomePage({
  authenticated = false,
  currentUser,
  onLogout = () => {},
}) {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const searchTerm = searchParams.get('query') || ''
  const [searchInput, setSearchInput] = useState(searchTerm)
  useEffect(() => setSearchInput(searchTerm), [searchTerm])
  const [subject, setSubject] = useState('')
  const [courseView, setCourseView] = useState('grid')
  const [docView, setDocView] = useState('grid')
  const popular = useLibraryData('popular-subjects', () => getSubjects({ size: 6 }))
  const catalog = useLibraryData('catalog', getAcademicCatalog)
  const subjects = [
    ...new Map(
      (catalog.data || [])
        .flatMap((faculty) => faculty.majors.flatMap((major) => major.subjects))
        .map((item) => [item.id, item]),
    ).values(),
  ]
  const { toast, notify, dismiss } = useToast()
  const follows = useSubjectFollows({ authenticated, currentUser, notify })
  const [deskRef, deskVisible] = useScrollReveal()
  const [subjectsRef, subjectsVisible] = useScrollReveal()
  const [docsRef, docsVisible] = useScrollReveal()

  const handleSubmit = (event) => {
    event.preventDefault()
    const query = searchInput.trim()
    const filters = new URLSearchParams()
    if (query) filters.set('query', query)
    if (subject) filters.set('subjectId', subject)
    navigate(`/explore${filters.size ? `?${filters}` : ''}`)
  }

  return (
    <div className="home-page">
      <HomeHeader
        currentUser={currentUser}
        authenticated={authenticated}
        onLogout={onLogout}
        onSearchChange={(event) => setSearchInput(event.target.value)}
        onSearchSubmit={handleSubmit}
        searchInput={searchInput}
      />
      <main id="main-content" className="home-main">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-hero__inner">
            <h1 id="home-title">Kho tài liệu học tập đại học</h1>
            <p className="home-hero__subtitle">
              Tra cứu giáo trình, bài giảng, đề thi và đồ án theo khoa, ngành và môn học do cộng đồng sinh viên chia sẻ.
            </p>

            <form className="home-search" role="search" onSubmit={handleSubmit}>
              <label className="home-search__input">
                <span className="sr-only">Từ khóa tìm kiếm</span>
                <Icon name="search" size={16} />
                <input
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Tìm môn học, tài liệu"
                  type="search"
                  value={searchInput}
                />
              </label>
              <label className="home-search__select">
                <span className="sr-only">Chọn môn học</span>
                <select
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                >
                  <option value="">Tất cả môn học</option>
                  {subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <button type="submit">Tìm kiếm</button>
            </form>

            <div className="home-hero__shortcuts">
              {authenticated ? (
                <>
                  <Link className="home-shortcut-btn home-shortcut-btn--primary" to="/upload">
                    Tải tài liệu lên
                  </Link>
                  <Link className="home-shortcut-btn home-shortcut-btn--secondary" to="/explore">
                    Khám phá tài liệu
                  </Link>
                </>
              ) : (
                <>
                  <Link className="home-shortcut-btn home-shortcut-btn--primary" to="/explore">
                    Khám phá tài liệu
                  </Link>
                  <Link className="home-shortcut-btn home-shortcut-btn--secondary" to="/upload" title="Đăng nhập để tải tài liệu lên">
                    Tải tài liệu lên
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        <section
          ref={deskRef}
          className={`home-band home-band--tinted apple-reveal${deskVisible ? ' apple-reveal--visible' : ''}`}
          aria-label="Mục lục học liệu nhanh"
        >
          <div className="home-band__inner">
            <aside className="home-desk">
              <div className="home-desk__head">
                <h2>Mục lục học liệu</h2>
                <div className="home-desk__head-meta">
                  {subjects.length > 0 && (
                    <span className="home-desk__count tabular-nums">
                      {formatDocumentNumber(subjects.length)} học phần
                    </span>
                  )}
                  <SectionLink to="/subjects">Tất cả môn học</SectionLink>
                </div>
              </div>

              <div className="home-desk__shelves">
                {DOCUMENT_SHELVES.map((shelf) => (
                  <Link
                    key={shelf.key}
                    className={`home-desk__shelf utex-card-cover--${shelf.variant}`}
                    to={`/explore?documentType=${shelf.key}`}
                  >
                    <span className="home-desk__shelf-media">
                      <img src={shelf.image} alt={shelf.alt} loading="lazy" />
                    </span>
                    <span className="home-desk__shelf-body">
                      <span className="home-desk__shelf-title">
                        <span>{shelf.label}</span>
                      </span>
                      <span className="home-desk__shelf-hint">{shelf.hint}</span>
                      <span className="home-desk__shelf-cta">Khám phá <Icon name="arrow" size={13} /></span>
                    </span>
                  </Link>
                ))}
              </div>
            </aside>
          </div>
        </section>

        <section
          ref={subjectsRef}
          className={`home-band home-band--white apple-reveal${subjectsVisible ? ' apple-reveal--visible' : ''}`}
          id="popular-courses"
          aria-labelledby="popular-title"
        >
          <div className="home-band__inner">
            <div className="home-section__header">
              <div>
                <h2 id="popular-title">Tổng quan môn học</h2>
                <p>Các học phần có nhiều giáo trình, bài giảng và đề thi được chia sẻ</p>
              </div>
              <div className="library-results-right">
                <ViewModeToggle value={courseView} onChange={setCourseView} label="Chế độ xem môn học" />
                <SectionLink to="/subjects">Xem tất cả môn học</SectionLink>
              </div>
            </div>

            <FollowError follows={follows} />
            <BrowseStatus
              resource={popular}
              view={courseView}
              skeletonCount={3}
              loading="Đang tải môn học…"
              empty="Chưa có môn học trong danh mục."
            />
            {popular.data && popular.data.items.length > 0 && (
              <div className={`home-grid home-grid--courses${courseView === 'list' ? ' utex-list-view' : ''}`}>
                {popular.data.items.map((item) => (
                  <SubjectCard subject={item} follows={follows} key={item.id} />
                ))}
              </div>
            )}
          </div>
        </section>

        <section
          ref={docsRef}
          className={`home-band home-band--tinted home-band--documents apple-reveal${docsVisible ? ' apple-reveal--visible' : ''}`}
          aria-labelledby="documents-title"
        >
          <div className="home-band__inner">
            <div className="home-section__header home-section__header--documents">
              <div>
                <h2 id="documents-title">Tài liệu phổ biến và mới tải lên</h2>
                <p>Tài liệu đã được kiểm duyệt và sẵn sàng xem trước hoặc tải xuống</p>
              </div>
              <div className="library-results-right">
                <ViewModeToggle value={docView} onChange={setDocView} label="Chế độ xem tài liệu" />
                <SectionLink to="/explore">Khám phá toàn bộ</SectionLink>
              </div>
            </div>
            <PublishedDocumentList key={searchTerm} query={searchTerm} view={docView} />
          </div>
        </section>
      </main>
      <PortalFooter authenticated={authenticated} />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  )
}
