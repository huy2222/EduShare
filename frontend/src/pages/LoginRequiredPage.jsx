import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import PortalFooter from '../components/PortalFooter'
import { HomeHeader } from './HomePage'
import '../styles/login-required.css'

export default function LoginRequiredPage({ title, description, returnTo }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  return (
    <div className="home-page login-required-page">
      <HomeHeader
        authenticated={false}
        loginReturnTo={returnTo}
        searchInput={search}
        onSearchChange={(event) => setSearch(event.target.value)}
        onSearchSubmit={(event) => {
          event.preventDefault()
          navigate(`/explore?${new URLSearchParams({ query: search.trim() })}`)
        }}
      />
      <main className="login-required-main">
        <section className="login-required-card" aria-labelledby="login-required-title">
          <div className="login-required-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3" />
            </svg>
          </div>
          <h1 id="login-required-title">{title}</h1>
          <p>{description}</p>
          <div className="login-required-actions">
            <Link className="login-required-primary" to="/login" state={{ returnTo }}>Đăng nhập</Link>
            <Link className="login-required-secondary" to="/">Về trang chủ</Link>
          </div>
        </section>
      </main>
      <PortalFooter authenticated={false} />
    </div>
  )
}
