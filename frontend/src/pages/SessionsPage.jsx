import { useEffect, useState } from 'react'
import { getSessions, logoutAll, revokeSession } from '../services/authApi'
import { ProfileShell } from './ProfilePages'

const formatTime = (value) => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : 'Chưa có'

export default function SessionsPage({ authenticated, currentUser, onLogout, onAllSessionsRevoked }) {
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
    <ProfileShell activeSidebar="sessions" authenticated={authenticated} currentUser={currentUser} onLogout={onLogout}>
      <section className="profile-overview-card utex-sessions-shell" aria-labelledby="sessions-title">
        <div className="utex-sessions-header">
          <div>
            <h1 id="sessions-title">Phiên đăng nhập</h1>
            <p>Xem thiết bị đã đăng nhập và thu hồi phiên không còn sử dụng.</p>
            <p className="utex-sessions-note">Access token đã cấp có thể tiếp tục hoạt động tối đa 15 phút sau khi thu hồi phiên.</p>
          </div>
          <button
            type="button"
            className="utex-btn-danger-outline"
            disabled={busyId !== null || loading}
            onClick={revokeAll}
          >
            Đăng xuất tất cả thiết bị
          </button>
        </div>

        {loading && <p className="library-message" role="status">Đang tải phiên đăng nhập…</p>}
        {error && <p className="library-inline-error" role="alert">{error}</p>}
        {!loading && !error && sessions.length === 0 && (
          <p className="library-message">Không có phiên đăng nhập còn hiệu lực.</p>
        )}

        {!loading && sessions.length > 0 && (
          <div className="utex-sessions-list">
            {sessions.map((session) => (
              <article key={session.id} className="utex-session-item">
                <div className="utex-session-item__main">
                  <h2>{session.deviceName || 'Thiết bị không xác định'}</h2>
                  <dl className="utex-session-meta">
                    <div>
                      <dt>Đăng nhập</dt>
                      <dd className="tabular-nums">{formatTime(session.createdAt)}</dd>
                    </div>
                    <div>
                      <dt>Hoạt động gần nhất</dt>
                      <dd className="tabular-nums">{formatTime(session.lastUsedAt)}</dd>
                    </div>
                    <div>
                      <dt>Hết hạn</dt>
                      <dd className="tabular-nums">{formatTime(session.expiresAt)}</dd>
                    </div>
                    <div>
                      <dt>IP tham khảo</dt>
                      <dd className="tabular-nums">{session.ipAddress || 'Không có'}</dd>
                    </div>
                  </dl>
                </div>
                <div className="utex-session-item__actions">
                  <button
                    type="button"
                    className="utex-btn-outline"
                    disabled={busyId !== null}
                    onClick={() => revoke(session.id)}
                  >
                    Thu hồi phiên
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </ProfileShell>
  )
}
