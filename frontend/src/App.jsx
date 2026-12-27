import { canEnterAdmin } from './services/adminAccess'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import HomePage, { HomeHeader } from './pages/HomePage'
import PortalFooter from './components/PortalFooter'
import FeedPage from './pages/FeedPage'
import PublicProfilePage from './pages/PublicProfilePage'
import PostDetailPage from './pages/PostDetailPage'
import AdminLayout from './pages/AdminLayout'
import DocumentDetailPage from './pages/DocumentDetailPage'
import ExplorePage from './pages/ExplorePage'
import SubjectsPage from './pages/SubjectsPage'
import SubjectDetailPage from './pages/SubjectDetailPage'
import LoginPage from './pages/LoginPage'
import LoginRequiredPage from './pages/LoginRequiredPage'
import MessagesPage from './pages/MessagesPage'
import RegisterPage from './pages/RegisterPage'
import LegalPage from './pages/LegalPage'
import UploadPage from './pages/UploadPage'
import QuizExplorePage from './pages/QuizExplorePage'
import QuizEditorPage from './pages/QuizEditorPage'
import QuizDetailPage from './pages/QuizDetailPage'
import QuizPlayPage from './pages/QuizPlayPage'
import QuizResultPage from './pages/QuizResultPage'
import MyQuizzesPage from './pages/MyQuizzesPage'
import {
  ChangePasswordPage,
  ForgotPasswordPage,
  PasswordResetOtpPage,
  ResetPasswordPage,
} from './pages/PasswordRecoveryPages'
import { EditProfilePage, ProfilePage } from './pages/ProfilePages'
import { DownloadHistoryPage, MyDocumentsPage } from './pages/WorkspacePages'
import MyDocumentDetailPage from './pages/MyDocumentDetailPage'
import EditMyDocumentPage from './pages/EditMyDocumentPage'
import {
  FavoriteDocumentsPage,
} from './pages/SettingsFavoritesPages'
import { clearCurrentUserCache, getCurrentUser, logout } from './services/authApi'
import ChatDock from './components/ChatDock'
import { ChatProvider } from './components/ChatProvider'
import { NotificationProvider } from './components/NotificationProvider'
import SessionExpiredDialog from './components/SessionExpiredDialog'
import './styles/social.css'
import './styles/chat.css'

const SESSION_PRESENT_KEY = 'edushare.sessionPresent'
const safeReturnTo = (path) => typeof path === 'string'
  && path.startsWith('/') && !path.startsWith('//')
  && !/[\r\n\\]/.test(path)
  && !/^\/(?:login|register)(?:[/?#]|$)/.test(path)
  ? path : null

export default function App() {
  const [authenticated, setAuthenticated] = useState(false)
  const [currentUser, setCurrentUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState(false)
  const [expiredReturnTo, setExpiredReturnTo] = useState(null)
  const navigate = useNavigate()
  const location = useLocation()
  const currentPath = useRef('/')
  const activeSession = useRef(false)
  currentPath.current = location.pathname + location.search + location.hash
  const { state } = location
  const returnTo = safeReturnTo(state?.returnTo)

  useEffect(() => {
    let active = true
    const sessionExpired = () => {
      if (!active) return
      const wasSignedIn = activeSession.current || localStorage.getItem(SESSION_PRESENT_KEY) === '1'
      if (wasSignedIn && safeReturnTo(currentPath.current)) {
        setExpiredReturnTo(currentPath.current)
      }
      activeSession.current = false
      localStorage.removeItem(SESSION_PRESENT_KEY)
      clearCurrentUserCache()
      setAuthError(false)
      setAuthenticated(false)
      setCurrentUser(null)
    }
    window.addEventListener('edushare:session-expired', sessionExpired)
    getCurrentUser()
      .then((response) => {
        if (active) {
          activeSession.current = true
          localStorage.setItem(SESSION_PRESENT_KEY, '1')
          setAuthError(false)
          setAuthenticated(true)
          setCurrentUser(response.result)
        }
      })
      .catch((error) => {
        if (active && (error.status === 0 || error.status >= 500)) {
          setAuthError(true)
        } else if (active) {
          setAuthenticated(false)
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })
    return () => {
      active = false
      window.removeEventListener('edushare:session-expired', sessionExpired)
    }
  }, [])

  const handleAuthenticated = async () => {
    setAuthenticated(true)
    setAuthError(false)
    try {
      const response = await getCurrentUser({ force: true })
      activeSession.current = true
      localStorage.setItem(SESSION_PRESENT_KEY, '1')
      setCurrentUser(response.result)
      navigate(returnTo || (canEnterAdmin(response.result) ? '/admin' : '/'), {
        replace: true,
      })
    } catch {
      setAuthenticated(false)
      setCurrentUser(null)
      setAuthError(false)
    }
  }

  const handleLoginAgain = () => {
    const destination = expiredReturnTo
    setExpiredReturnTo(null)
    localStorage.removeItem(SESSION_PRESENT_KEY)
    navigate('/login', { state: { returnTo: destination } })
  }

  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      // The local UI is cleared even if the network is unavailable. The
      // server-side logout endpoint remains idempotent on the next attempt.
    } finally {
      activeSession.current = false
      localStorage.removeItem(SESSION_PRESENT_KEY)
      setAuthenticated(false)
      setCurrentUser(null)
      setAuthError(false)
      navigate('/', { replace: true })
    }
  }

  const handlePasswordChanged = () => {
    activeSession.current = false
    localStorage.removeItem(SESSION_PRESENT_KEY)
    clearCurrentUserCache()
    setAuthenticated(false)
    setCurrentUser(null)
    setAuthError(false)
    navigate('/login', {
      replace: true,
      state: {
        notice: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.',
      },
    })
  }

  const handleUserUpdated = (updates) => {
    setCurrentUser((prev) => (prev ? { ...prev, ...updates } : prev))
  }

  const sharedProps = {
    authenticated,
    currentUser,
    onLogout: handleLogout,
    onUserUpdated: handleUserUpdated,
  }
  const protectedPage = (element, title, description, path) => authLoading
    ? null
    : authError ? (
      <div className="home-page login-required-page">
        <HomeHeader authenticated={false} hideSearch />
        <main id="main-content" className="login-required-main" role="alert">
          <section className="login-required-card">
            <h1>Không thể kiểm tra phiên đăng nhập</h1>
            <p>Máy chủ đang tạm gián đoạn hoặc mất kết nối. Vui lòng thử tải lại trang.</p>
            <div className="login-required-actions">
              <button type="button" className="login-required-primary" onClick={() => window.location.reload()}>
                Thử lại
              </button>
              <Link className="login-required-secondary" to="/">Về trang chủ</Link>
            </div>
          </section>
        </main>
        <PortalFooter authenticated={false} />
      </div>
    )
    : authenticated ? element : <LoginRequiredPage title={title} description={description} returnTo={path} />
  const authenticatedLandingPage = canEnterAdmin(currentUser) ? '/admin' : '/'
  const loginElement = authLoading
    ? null
    : authenticated
      ? <Navigate to={returnTo || authenticatedLandingPage} replace />
      : <LoginPage onAuthenticated={handleAuthenticated} />
  const registerElement = authLoading
    ? null
    : authenticated
      ? <Navigate to={authenticatedLandingPage} replace />
      : <RegisterPage onAuthenticated={handleAuthenticated} />

  return (
    <NotificationProvider authenticated={authenticated}>
    <ChatProvider authenticated={authenticated}>
    <Routes>
      <Route
        path="/admin"
        element={
          <AdminLayout
            currentUser={currentUser}
            authLoading={authLoading}
            onLogout={handleLogout}
          />
        }
      />
      <Route
        path="/admin/:section"
        element={
          <AdminLayout
            currentUser={currentUser}
            authLoading={authLoading}
            onLogout={handleLogout}
          />
        }
      />
      <Route
        path="/admin/:section/:documentId/:action?"
        element={<AdminLayout currentUser={currentUser} authLoading={authLoading} onLogout={handleLogout} />}
      />
      <Route path="/" element={<HomePage {...sharedProps} />} />
      <Route path="/feed" element={protectedPage(
        <FeedPage {...sharedProps} />,
        'Đăng nhập để xem Bảng tin',
        'Đăng nhập để xem bài viết, thảo luận và chia sẻ tài liệu với cộng đồng.',
        location.pathname + location.search,
      )} />
      <Route path="/posts/:id" element={protectedPage(
        <PostDetailPage {...sharedProps} />,
        'Đăng nhập để xem bài viết',
        'Đăng nhập để xem chi tiết bài viết và tham gia bình luận.',
        location.pathname + location.search,
      )} />
      <Route path="/friends" element={protectedPage(
        <FeedPage {...sharedProps} initialView="people" />,
        'Đăng nhập để xem Bạn bè',
        'Đăng nhập để quản lý bạn bè, lời mời kết bạn và tìm kiếm sinh viên EduShare.',
        location.pathname + location.search,
      )} />
      <Route path="/messages" element={protectedPage(
        <MessagesPage {...sharedProps} />,
        'Đăng nhập để nhắn tin',
        'Đăng nhập để trò chuyện và trao đổi tài liệu học tập với sinh viên EduShare.',
        location.pathname + location.search,
      )} />
      <Route path="/users/:userId" element={<PublicProfilePage {...sharedProps} />} />
      <Route path="/feed/profile/:slug" element={<PublicProfilePage {...sharedProps} />} />
      <Route path="/explore" element={<ExplorePage {...sharedProps} />} />
      <Route path="/documents/:id" element={<DocumentDetailPage {...sharedProps} />} />
      <Route path="/subjects" element={<SubjectsPage {...sharedProps} />} />
      <Route path="/subjects/:id" element={<SubjectDetailPage {...sharedProps} />} />
      <Route path="/quizzes" element={protectedPage(
        <QuizExplorePage {...sharedProps} />,
        'Đăng nhập để khám phá trắc nghiệm',
        'Đăng nhập tài khoản EduShare để tìm và luyện tập các bộ câu hỏi theo môn học.',
        location.pathname + location.search,
      )} />
      <Route path="/quizzes/new" element={protectedPage(
        <QuizEditorPage {...sharedProps} />,
        'Đăng nhập để tạo bộ Quiz',
        'Đăng nhập để soạn câu hỏi trắc nghiệm và chia sẻ với cộng đồng sinh viên.',
        location.pathname + location.search,
      )} />
      <Route path="/quizzes/:id/edit" element={protectedPage(
        <QuizEditorPage {...sharedProps} />,
        'Đăng nhập để chỉnh sửa bộ Quiz',
        'Đăng nhập để cập nhật nội dung bộ câu hỏi của bạn.',
        location.pathname + location.search,
      )} />
      <Route path="/quizzes/:id/play" element={protectedPage(
        <QuizPlayPage {...sharedProps} />,
        'Đăng nhập để làm bài trắc nghiệm',
        'Đăng nhập để tiếp tục lượt làm bài trắc nghiệm của bạn.',
        location.pathname + location.search,
      )} />
      <Route path="/quizzes/attempts/:attemptId" element={protectedPage(
        <QuizResultPage {...sharedProps} />,
        'Đăng nhập để xem kết quả làm bài',
        'Đăng nhập để xem điểm số và đáp án chi tiết lượt làm bài.',
        location.pathname + location.search,
      )} />
      <Route path="/quizzes/:id" element={protectedPage(
        <QuizDetailPage {...sharedProps} />,
        'Đăng nhập để xem bộ Quiz',
        'Đăng nhập để xem thông tin chi tiết và bắt đầu làm bài trắc nghiệm.',
        location.pathname + location.search,
      )} />
      <Route path="/my-quizzes" element={protectedPage(
        <MyQuizzesPage {...sharedProps} />,
        'Đăng nhập để xem Quiz của tôi',
        'Đăng nhập để quản lý bộ quiz bạn đã tạo và lịch sử làm bài.',
        '/my-quizzes',
      )} />
      <Route
        path="/login"
        element={loginElement}
      />
      <Route
        path="/register"
        element={registerElement}
      />
      <Route
        path="/forgot-password"
        element={<ForgotPasswordPage {...sharedProps} />}
      />
      <Route
        path="/reset-password/otp"
        element={<PasswordResetOtpPage {...sharedProps} />}
      />
      <Route
        path="/reset-password"
        element={<ResetPasswordPage {...sharedProps} />}
      />
      <Route
        path="/change-password"
        element={protectedPage(
          <ChangePasswordPage {...sharedProps} onPasswordChanged={handlePasswordChanged} />,
          'Đăng nhập để đổi mật khẩu',
          'Đăng nhập tài khoản EduShare để thay đổi mật khẩu đăng nhập của bạn.',
          '/change-password',
        )}
      />
      <Route path="/upload" element={protectedPage(
        <UploadPage {...sharedProps} />,
        'Đăng nhập để tải tài liệu lên',
        'Đăng nhập để chia sẻ tài liệu học tập với cộng đồng.',
        '/upload',
      )} />
      <Route path="/profile" element={<ProfilePage {...sharedProps} />} />
      <Route path="/my-posts" element={protectedPage(
        <FeedPage {...sharedProps} initialView="manage-posts" />,
        'Đăng nhập để quản lý bài viết',
        'Đăng nhập để quản lý bài viết đã đăng và theo dõi trạng thái kiểm duyệt.',
        location.pathname + location.search,
      )} />
      <Route path="/my-posts/:id" element={<Navigate to="/feed?view=manage-posts" replace />} />
      <Route
        path="/profile/edit"
        element={<EditProfilePage {...sharedProps} />}
      />
      <Route
        path="/downloads"
        element={<DownloadHistoryPage {...sharedProps} />}
      />
      <Route
        path="/my-documents"
        element={<MyDocumentsPage {...sharedProps} />}
      />
      <Route
        path="/my-documents/:id"
        element={<MyDocumentDetailPage {...sharedProps} />}
      />
      <Route
        path="/my-documents/:id/edit"
        element={<EditMyDocumentPage {...sharedProps} />}
      />
      <Route
        path="/notifications"
        element={<Navigate to="/" replace />}
      />
      <Route
        path="/settings"
        element={<Navigate to="/profile" replace />}
      />
      <Route
        path="/favorites"
        element={<FavoriteDocumentsPage {...sharedProps} authLoading={authLoading} />}
      />
      <Route
        path="/terms"
        element={<LegalPage type="terms" {...sharedProps} />}
      />
      <Route
        path="/privacy"
        element={<LegalPage type="privacy" {...sharedProps} />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    {expiredReturnTo && <SessionExpiredDialog onLoginAgain={handleLoginAgain} />}
    <ChatDock authenticated={authenticated} />
    </ChatProvider>
    </NotificationProvider>
  )
}
