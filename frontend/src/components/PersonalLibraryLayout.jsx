import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { HomeHeader } from '../pages/HomePage'
import PortalFooter from './PortalFooter'
import PersonalLibraryTabs from './PersonalLibraryTabs'
import '../styles/personal-library.css'

const TAB_DESCRIPTIONS = {
  documents: 'Quản lý tài liệu bạn đã tải lên, theo dõi trạng thái kiểm duyệt và chỉnh sửa nội dung.',
  favorites: 'Các tài liệu học tập bạn đã đánh dấu lưu lại để xem nhanh và ôn tập.',
  downloads: 'Danh sách các tài liệu bạn đã tải về gần đây trên trình duyệt này.',
}

export default function PersonalLibraryLayout({
  active = 'documents',
  authenticated = false,
  currentUser,
  onLogout = () => {},
  children,
}) {
  const [headerSearch, setHeaderSearch] = useState('')
  const navigate = useNavigate()

  return (
    <div className="pl-page">
      <HomeHeader
        activePage=""
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
        searchInput={headerSearch}
        onSearchChange={(event) => setHeaderSearch(event.target.value)}
        onSearchSubmit={(event) => {
          event.preventDefault()
          const q = headerSearch.trim()
          navigate(q ? `/explore?${new URLSearchParams({ query: q })}` : '/explore')
        }}
      />

      <main id="main-content" className="pl-main">
        <header className="pl-header">
          <div className="pl-header__text">
            <h1>Thư viện cá nhân</h1>
            <p>{TAB_DESCRIPTIONS[active] || TAB_DESCRIPTIONS.documents}</p>
          </div>
          <Link className="pl-upload-btn" to="/upload">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V4" />
              <path d="m7 9 5-5 5 5" />
              <path d="M5 20h14" />
            </svg>
            <span>Đăng tải tài liệu mới</span>
          </Link>
        </header>

        <PersonalLibraryTabs active={active} />

        <div className="pl-content">{children}</div>
      </main>

      <PortalFooter authenticated={authenticated} />
    </div>
  )
}
