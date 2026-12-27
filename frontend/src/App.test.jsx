import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, useLocation } from 'react-router-dom'
import App from './App'
import { getCurrentUser, login, logout } from './services/authApi'
import { getFeedPosts, getMyFeedPosts } from './services/postApi'
import { getAcademicCatalog } from './services/academicApi'

vi.mock('@react-oauth/google', () => ({
  GoogleLogin: () => <button type="button">Continue with Google</button>,
}))

vi.mock('./services/authApi', async () => {
  const actual = await vi.importActual('./services/authApi')
  return {
    ...actual,
    getCurrentUser: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  }
})

vi.mock('./services/postApi', async () => {
  const actual = await vi.importActual('./services/postApi')
  return { ...actual, getFeedPosts: vi.fn(), getMyFeedPosts: vi.fn() }
})

vi.mock('./services/academicApi', async () => {
  const actual = await vi.importActual('./services/academicApi')
  return { ...actual, getAcademicCatalog: vi.fn() }
})

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname + location.search + location.hash}</output>
}

describe('App authentication navigation', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.clearAllMocks()
    getCurrentUser.mockRejectedValue(new Error('No active session'))
    logout.mockResolvedValue({ code: 1000 })
    getFeedPosts.mockResolvedValue({ result: { items: [] } })
    getMyFeedPosts.mockResolvedValue({ result: { items: [] } })
    getAcademicCatalog.mockResolvedValue({ result: [] })
  })

  it('opens the home page first and exposes login and registration actions', () => {
    render(<MemoryRouter><App /></MemoryRouter>)

    expect(screen.getByRole('heading', { name: /Kho tài liệu học tập/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Đăng ký' })).toHaveAttribute('href', '/register')
  })

  it('returns home after login and allows the user to log out', async () => {
    login.mockResolvedValue({
      code: 1000,
      result: { token: 'session-jwt', authenticated: true },
    })
    render(<MemoryRouter><App /></MemoryRouter>)

    fireEvent.click(screen.getByRole('link', { name: 'Đăng nhập' }))
    await screen.findByRole('heading', { name: 'Đăng nhập EduShare' })
    getCurrentUser.mockResolvedValue({ result: { email: 'student@university.edu.vn', roles: ['USER'] } })
    fireEvent.change(screen.getByLabelText('Email hoặc tài khoản'), {
      target: { value: 'student@university.edu.vn' },
    })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'Password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))

    await screen.findByRole('heading', { name: /Kho tài liệu học tập/i })
    expect(sessionStorage.getItem('edushare.accessToken')).toBeNull()
    expect(screen.getByText('Tài khoản')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    await waitFor(() => expect(sessionStorage.getItem('edushare.accessToken')).toBeNull())
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument()
  })

  it.each(['/login', '/register'])(
    'restores an existing session instead of showing %s',
    async (initialEntry) => {
      getCurrentUser.mockResolvedValue({
        code: 1000,
        result: { email: 'student@university.edu.vn', roles: ['USER'] },
      })

      render(
        <MemoryRouter initialEntries={[initialEntry]}>
          <App />
        </MemoryRouter>,
      )

      expect(
        await screen.findByRole('heading', { name: /Kho tài liệu học tập/i }),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { name: 'Đăng nhập EduShare' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { name: 'Tạo tài khoản mới' }),
      ).not.toBeInTheDocument()
    },
  )

  it.each([
    ['/feed', 'Đăng nhập để xem Bảng tin'],
    ['/feed?view=mine', 'Đăng nhập để xem Bảng tin'],
    ['/upload', 'Đăng nhập để tải tài liệu lên'],
  ])('asks guests to sign in before opening %s', async (path, title) => {
    render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('main').querySelector('a[href="/login"]')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gửi tài liệu' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đăng bài' })).not.toBeInTheDocument()
    expect(getFeedPosts).not.toHaveBeenCalled()
    expect(getMyFeedPosts).not.toHaveBeenCalled()
    expect(getAcademicCatalog).not.toHaveBeenCalled()
  })

  it.each([
    ['/feed', 'region', 'Bảng tin học tập'],
    ['/feed?view=mine', 'region', 'Bài viết của tôi'],
    ['/upload', 'button', 'Gửi tài liệu'],
  ])('returns to %s after a guest signs in', async (path, role, name) => {
    getCurrentUser.mockRejectedValueOnce(new Error('No active session'))
      .mockResolvedValueOnce({ result: { email: 'student@university.edu.vn', roles: ['USER'] } })
    login.mockResolvedValue({ code: 1000, result: { authenticated: true } })
    render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)

    await screen.findByRole('heading', { name: /Đăng nhập để/ })
    fireEvent.click((path === '/feed'
      ? screen.getByRole('banner')
      : screen.getByRole('main')).querySelector('a[href="/login"]'))
    await screen.findByRole('heading', { name: 'Đăng nhập EduShare' })
    fireEvent.change(screen.getByLabelText('Email hoặc tài khoản'), {
      target: { value: 'student@university.edu.vn' },
    })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'Password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))

    expect(await screen.findByRole(role, { name })).toBeInTheDocument()
  })

  it('shows a central expiry dialog and returns to the exact page after login', async () => {
    const user = { email: 'student@university.edu.vn', roles: ['USER'] }
    getCurrentUser.mockResolvedValue({ result: user })
    login.mockResolvedValue({ code: 1000, result: { authenticated: true } })
    render(
      <MemoryRouter initialEntries={['/upload?draft=42#review']}>
        <App />
        <LocationProbe />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('button', { name: 'Gửi tài liệu' })).toBeInTheDocument()
    fireEvent(window, new Event('edushare:session-expired'))
    expect(await screen.findByRole('alertdialog', { name: 'Phiên đăng nhập của bạn đã hết hạn' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập lại' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/login')

    await screen.findByRole('heading', { name: 'Đăng nhập EduShare' })
    fireEvent.change(screen.getByLabelText('Email hoặc tài khoản'), {
      target: { value: user.email },
    })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'Password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/upload?draft=42#review'))
    expect(screen.getByRole('button', { name: 'Gửi tài liệu' })).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('does not show an expiry dialog to a guest without a previous session', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)
    await screen.findByRole('link', { name: 'Đăng nhập' })
    fireEvent(window, new Event('edushare:session-expired'))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('shows the expiry dialog after a reload of a previously signed-in browser', async () => {
    localStorage.setItem('edushare.sessionPresent', '1')
    render(<MemoryRouter initialEntries={['/my-documents']}><App /></MemoryRouter>)
    await screen.findByRole('link', { name: 'Đăng nhập' })

    fireEvent(window, new Event('edushare:session-expired'))
    expect(screen.getByRole('alertdialog', { name: 'Phiên đăng nhập của bạn đã hết hạn' })).toBeInTheDocument()
    expect(localStorage.getItem('edushare.sessionPresent')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập lại' }))
    expect(await screen.findByRole('heading', { name: 'Đăng nhập EduShare' })).toBeInTheDocument()
  })

  it('shows streamlined account menu items and 3-tab personal library', async () => {
    getCurrentUser.mockResolvedValue({ result: { email: 'student@university.edu.vn', fullName: 'Hoàng Thiện', roles: ['USER'] } })
    render(<MemoryRouter initialEntries={['/my-documents']}><App /></MemoryRouter>)

    const libraryNav = await screen.findByRole('navigation', { name: 'Thư viện cá nhân' })
    expect(within(libraryNav).getByRole('link', { name: 'Tài liệu của tôi' })).toHaveAttribute('aria-current', 'page')
    expect(within(libraryNav).getByRole('link', { name: 'Tài liệu yêu thích' })).toHaveAttribute('href', '/favorites')
    expect(within(libraryNav).getByRole('link', { name: 'Lịch sử tải xuống' })).toHaveAttribute('href', '/downloads')

    fireEvent.click(screen.getByRole('button', { name: 'Mở trình đơn tài khoản' }))
    const popover = document.getElementById('home-profile-popover')
    expect(within(popover).getByRole('link', { name: 'Hồ sơ cá nhân' })).toHaveAttribute('href', '/profile')
    expect(within(popover).getByRole('link', { name: 'Đổi mật khẩu' })).toHaveAttribute('href', '/change-password')
    expect(within(popover).getByRole('link', { name: 'Thư viện cá nhân' })).toHaveAttribute('href', '/my-documents')
    expect(within(popover).getByRole('link', { name: 'Quiz của tôi' })).toHaveAttribute('href', '/my-quizzes')
    expect(within(popover).queryByRole('link', { name: 'Phiên đăng nhập' })).not.toBeInTheDocument()
    expect(within(popover).queryByRole('link', { name: /Bạn bè/ })).not.toBeInTheDocument()
    expect(within(popover).queryByRole('link', { name: 'Tài liệu yêu thích' })).not.toBeInTheDocument()
  })
})
