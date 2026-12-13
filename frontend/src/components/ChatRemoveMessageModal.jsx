import { useEffect, useState } from 'react'

export default function ChatRemoveMessageModal({
  message,
  busy = false,
  onClose,
  onConfirm,
}) {
  const canRecallEveryone = Boolean(message?.mine && !message?.recalled)
  const [scope, setScope] = useState(canRecallEveryone ? 'EVERYONE' : 'SELF')

  useEffect(() => {
    setScope(canRecallEveryone ? 'EVERYONE' : 'SELF')
  }, [message?.id, canRecallEveryone])

  useEffect(() => {
    if (!message) return undefined
    const handleKey = (event) => {
      if (event.key === 'Escape' && !busy) {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [message, busy, onClose])

  if (!message) return null

  const title = canRecallEveryone
    ? 'Bạn muốn thu hồi tin nhắn này ở phía ai?'
    : 'Gỡ ở phía bạn?'

  return (
    <div
      className="social-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={() => {
        if (!busy) onClose()
      }}
    >
      <div className="chat-fb-modal" onClick={(e) => e.stopPropagation()}>
        <div className="chat-fb-modal__header">
          <h2>{title}</h2>
          <button
            type="button"
            className="chat-fb-modal__close"
            aria-label="Đóng"
            disabled={busy}
            onClick={onClose}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="chat-fb-modal__body">
          {canRecallEveryone ? (
            <div className="chat-fb-modal__radio-list">
              <label className="chat-fb-modal__radio-row">
                <input
                  type="radio"
                  name="remove-scope"
                  value="EVERYONE"
                  checked={scope === 'EVERYONE'}
                  onChange={() => setScope('EVERYONE')}
                />
                <span className={`chat-fb-modal__radio-dot${scope === 'EVERYONE' ? ' is-checked' : ''}`} aria-hidden="true" />
                <div className="chat-fb-modal__radio-text">
                  <strong>Thu hồi với mọi người</strong>
                  <span>
                    Tin nhắn này sẽ bị thu hồi với mọi người trong đoạn chat. Những người khác có thể đã xem tin nhắn đó.
                  </span>
                </div>
              </label>

              <label className="chat-fb-modal__radio-row">
                <input
                  type="radio"
                  name="remove-scope"
                  value="SELF"
                  checked={scope === 'SELF'}
                  onChange={() => setScope('SELF')}
                />
                <span className={`chat-fb-modal__radio-dot${scope === 'SELF' ? ' is-checked' : ''}`} aria-hidden="true" />
                <div className="chat-fb-modal__radio-text">
                  <strong>Thu hồi với bạn</strong>
                  <span>
                    Tin nhắn này sẽ bị gỡ khỏi thiết bị của bạn, nhưng vẫn hiển thị với các thành viên khác trong đoạn chat.
                  </span>
                </div>
              </label>
            </div>
          ) : (
            <p className="chat-fb-modal__desc">
              Tin nhắn này sẽ bị gỡ khỏi thiết bị của bạn, nhưng vẫn hiển thị với người kia trong đoạn chat.
            </p>
          )}
        </div>

        <div className="chat-fb-modal__footer">
          <button
            type="button"
            className="chat-fb-modal__cancel"
            disabled={busy}
            onClick={onClose}
          >
            Hủy
          </button>
          <button
            type="button"
            className="chat-fb-modal__confirm"
            disabled={busy}
            onClick={() => onConfirm(canRecallEveryone ? scope : 'SELF')}
          >
            {busy ? 'Đang xử lý...' : 'Gỡ'}
          </button>
        </div>
      </div>
    </div>
  )
}
