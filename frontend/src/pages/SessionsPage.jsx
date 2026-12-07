import { useEffect, useState } from 'react'
import { getSessions, logoutAll, revokeSession } from '../services/authApi'
import { ProfileShell } from './ProfilePages'

const formatTime = (value) => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : 'Chưa có'

export default function SessionsPage({ authenticated, onLogout, onAllSessionsRevoked }) {
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    let active = true
    getSessions()
      .then((response) => { if (active) setSessions(response.result || []) })
      .catch((requestError) => { if (active) setError(requestError.message || 'Không thể tải phiên đăng nhập.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const revoke = async (id) => {
    setBusyId(id)
    setError('')
    try {
      await revokeSession(id)
      setSessions((current) => current.filter((session) => session.id !== id))
    } catch (requestError) {
      setError(requestError.message || 'Không thể thu hồi phiên đăng nhập.')
    } finally {
      setBusyId(null)
    }
  }

  const revokeAll = async () => {
    setBusyId('all')
    setError('')
    try {
      await logoutAll()
      onAllSessionsRevoked()
    } catch (requestError) {
      setError(requestError.message || 'Không thể đăng xuất tất cả thiết bị.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <ProfileShell activeSidebar="sessions" authenticated={authenticated} onLogout={onLogout}>
      <section className="profile-overview-card" aria-labelledby="sessions-title">
        <div className="profile-overview-card__body">
          <div>
            <h1 id="sessions-title">Phiên đăng nhập</h1>
            <p>Xem thiết bị đã đăng nhập và thu hồi phiên không còn sử dụng.</p>
            <p>Access token đã cấp có thể tiếp tục hoạt động tối đa 15 phút sau khi thu hồi phiên.</p>
          </div>
          <button type="button" disabled={busyId !== null || loading} onClick={revokeAll}>
            Đăng xuất tất cả thiết bị
          </button>
        </div>
        {loading && <p role="status">Đang tải phiên đăng nhập…</p>}
        {error && <p role="alert">{error}</p>}
        {!loading && !error && sessions.length === 0 && <p>Không có phiên đăng nhập còn hiệu lực.</p>}
        {!loading && sessions.map((session) => (
          <article key={session.id} className="profile-overview-card__about">
            <h2>{session.deviceName || 'Thiết bị không xác định'}</h2>
            <p>Đăng nhập: {formatTime(session.createdAt)}</p>
            <p>Hoạt động gần nhất: {formatTime(session.lastUsedAt)}</p>
            <p>Hết hạn: {formatTime(session.expiresAt)}</p>
            <p>IP tham khảo: {session.ipAddress || 'Không có'}</p>
            <button type="button" disabled={busyId !== null} onClick={() => revoke(session.id)}>
              Thu hồi phiên
            </button>
          </article>
        ))}
      </section>
    </ProfileShell>
  )
}
