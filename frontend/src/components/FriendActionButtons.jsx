import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  acceptFriendRequest,
  blockUser,
  cancelFriendRequest,
  rejectFriendRequest,
  sendFriendRequest,
  unblockUser,
  unfriendUser,
} from '../services/socialApi'

export default function FriendActionButtons({
  userId,
  relationshipStatus = 'NONE',
  authenticated = false,
  onStatusChange,
  onNotify,
  compact = false,
  showBlock = false,
}) {
  const [busy, setBusy] = useState('')

  if (!userId) return null

  if (relationshipStatus === 'SELF') {
    if (compact) return null
    return (
      <div className="social-actions">
        <Link className="social-btn social-btn--secondary" to="/profile/edit">
          Chỉnh sửa hồ sơ
        </Link>
      </div>
    )
  }

  if (!authenticated) {
    return (
      <div className="social-actions">
        <Link className="social-btn social-btn--primary" to="/login">
          Đăng nhập để kết bạn
        </Link>
      </div>
    )
  }

  const runAction = async (key, action, nextStatus, message) => {
    if (busy) return
    setBusy(key)
    try {
      const response = await action()
      const resolved = response?.result?.relationshipStatus || nextStatus
      onStatusChange?.(resolved)
      if (message) onNotify?.(message)
    } catch (error) {
      onNotify?.(error.message || 'Không thể thực hiện thao tác.', true)
    } finally {
      setBusy('')
    }
  }

  if (relationshipStatus === 'BLOCKED_BY_ME') {
    return (
      <div className="social-actions">
        <button
          type="button"
          className="social-btn social-btn--secondary"
          disabled={Boolean(busy)}
          onClick={() => runAction('unblock', () => unblockUser(userId), 'NONE', 'Đã bỏ chặn người dùng.')}
        >
          {busy === 'unblock' ? 'Đang xử lý…' : 'Bỏ chặn'}
        </button>
      </div>
    )
  }

  return (
    <div className={`social-actions${compact ? ' social-actions--compact' : ''}`}>
      {relationshipStatus === 'NONE' && (
        <button
          type="button"
          className="social-btn social-btn--primary"
          disabled={Boolean(busy)}
          onClick={() => runAction('add', () => sendFriendRequest(userId), 'PENDING_SENT', 'Đã gửi lời mời kết bạn.')}
        >
          {busy === 'add' ? 'Đang gửi…' : 'Kết bạn'}
        </button>
      )}

      {relationshipStatus === 'PENDING_SENT' && (
        <button
          type="button"
          className="social-btn social-btn--secondary"
          disabled={Boolean(busy)}
          onClick={() => runAction('cancel', () => cancelFriendRequest(userId), 'NONE', 'Đã hủy lời mời kết bạn.')}
        >
          {busy === 'cancel' ? 'Đang hủy…' : 'Hủy lời mời'}
        </button>
      )}

      {relationshipStatus === 'PENDING_RECEIVED' && (
        <>
          <button
            type="button"
            className="social-btn social-btn--primary"
            disabled={Boolean(busy)}
            onClick={() => runAction('accept', () => acceptFriendRequest(userId), 'FRIENDS', 'Đã trở thành bạn bè.')}
          >
            {busy === 'accept' ? 'Đang xử lý…' : 'Chấp nhận'}
          </button>
          <button
            type="button"
            className="social-btn social-btn--ghost"
            disabled={Boolean(busy)}
            onClick={() => runAction('reject', () => rejectFriendRequest(userId), 'NONE', 'Đã từ chối lời mời.')}
          >
            Từ chối
          </button>
        </>
      )}

      {relationshipStatus === 'FRIENDS' && (
        <button
          type="button"
          className="social-btn social-btn--secondary"
          disabled={Boolean(busy)}
          onClick={() => runAction('unfriend', () => unfriendUser(userId), 'NONE', 'Đã hủy kết bạn.')}
        >
          {busy === 'unfriend' ? 'Đang xử lý…' : 'Bạn bè · Hủy'}
        </button>
      )}

      {showBlock && (
        <button
          type="button"
          className="social-btn social-btn--danger-ghost"
          disabled={Boolean(busy)}
          onClick={() => runAction('block', () => blockUser(userId), 'BLOCKED_BY_ME', 'Đã chặn người dùng.')}
        >
          Chặn
        </button>
      )}
    </div>
  )
}
