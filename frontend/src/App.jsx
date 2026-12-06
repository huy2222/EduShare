import { canEnterAdmin } from './services/adminAccess'
import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import HomePage from './pages/HomePage'
import FeedPage from './pages/FeedPage'
import PublicProfilePage from './pages/PublicProfilePage'
import AdminLayout from './pages/AdminLayout'
import DocumentDetailPage from './pages/DocumentDetailPage'
import ExplorePage from './pages/ExplorePage'
import SubjectsPage from './pages/SubjectsPage'
import SubjectDetailPage from './pages/SubjectDetailPage'
import LoginPage from './pages/LoginPage'
import LoginRequiredPage from './pages/LoginRequiredPage'
import RegisterPage from './pages/RegisterPage'
import UploadPage from './pages/UploadPage'
import {
  ForgotPasswordPage,
  PasswordResetOtpPage,
  ResetPasswordPage,
} from './pages/PasswordRecoveryPages'
import { EditProfilePage, MyPostDetailPage, MyPostsPage, ProfilePage } from './pages/ProfilePages'
import { DownloadHistoryPage, MyDocumentsPage, NotificationsPage } from './pages/WorkspacePages'
import MyDocumentDetailPage from './pages/MyDocumentDetailPage'
import EditMyDocumentPage from './pages/EditMyDocumentPage'
import {
  FavoriteDocumentsPage,
} from './pages/SettingsFavoritesPages'
import { getCurrentUser, logout } from './services/authApi'
import { NotificationProvider } from './components/NotificationProvider'

export default function App() {
  const [authenticated, setAuthenticated] = useState(false)
  const [currentUser, setCurrentUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const navigate = useNavigate()
  const location = useLocation()
  const { state } = location
  const requestedPath = state?.returnTo
  const returnTo = typeof requestedPath === 'string'
    && (requestedPath === '/favorites' || requestedPath === '/feed' || requestedPath === '/feed?view=mine'
      || requestedPath === '/upload' || /^\/documents\/[\da-f-]{36}$/i.test(requestedPath)
      || /^\/subjects(?:\/[\da-f-]{36})?(?:\?[^#\r\n]*)?$/i.test(requestedPath))
    ? requestedPath
    : null

  useEffect(() => {
    let active = true
    getCurrentUser()
      .then((response) => {
        if (active) {
          setAuthenticated(true)
          setCurrentUser(response.result)
        }
      })
      .catch(() => {
        if (active) setAuthenticated(false)
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleAuthenticated = async () => {
    setAuthenticated(true)
    try {
      const response = await getCurrentUser({ force: true })
      setCurrentUser(response.result)
      navigate(returnTo || (canEnterAdmin(response.result) ? '/admin' : '/'), {
        replace: true,
      })
    } catch {
      navigate('/', { replace: true })
    }
  }

  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      // The local UI is cleared even if the network is unavailable. The
      // server-side logout endpoint remains idempotent on the next attempt.
    } finally {
      setAuthenticated(false)
      setCurrentUser(null)
      navigate('/', { replace: true })
    }
  }

  const sharedProps = { authenticated, currentUser, onLogout: handleLogout }
  const protectedPage = (element, title, description, path) => authLoading
    ? null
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
      <Route path="/" element={<HomePage {...sharedProps} />} />
      <Route path="/feed" element={protectedPage(
        <FeedPage {...sharedProps} />,
        'Đăng nhập để xem Bảng tin',
        'Đăng nhập để xem bài viết, thảo luận và chia sẻ tài liệu với cộng đồng.',
        location.search === '?view=mine' ? '/feed?view=mine' : '/feed',
      )} />
      <Route path="/feed/profile/:slug" element={<PublicProfilePage {...sharedProps} />} />
      <Route path="/explore" element={<ExplorePage {...sharedProps} />} />
      <Route path="/documents/:id" element={<DocumentDetailPage {...sharedProps} />} />
      <Route path="/subjects" element={<SubjectsPage {...sharedProps} />} />
      <Route path="/subjects/:id" element={<SubjectDetailPage {...sharedProps} />} />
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
      <Route path="/upload" element={protectedPage(
        <UploadPage {...sharedProps} />,
        'Đăng nhập để tải tài liệu lên',
        'Đăng nhập để chia sẻ tài liệu học tập với cộng đồng.',
        '/upload',
      )} />
      <Route path="/profile" element={<ProfilePage {...sharedProps} />} />
      <Route path="/my-posts" element={<MyPostsPage {...sharedProps} />} />
      <Route path="/my-posts/:id" element={<MyPostDetailPage {...sharedProps} />} />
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
        element={<NotificationsPage {...sharedProps} />}
      />
      <Route
        path="/settings"
        element={<Navigate to="/profile" replace />}
      />
      <Route
        path="/favorites"
        element={<FavoriteDocumentsPage {...sharedProps} authLoading={authLoading} />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </NotificationProvider>
  )
}
