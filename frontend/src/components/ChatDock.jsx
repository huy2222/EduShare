import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import ChatMessageList from './ChatMessageList'
import { useChat } from './ChatProvider'
import ChatRemoveMessageModal from './ChatRemoveMessageModal'
import ChatShareModal from './ChatShareModal'
import {
  acceptMessageRequest,
  deleteConversation,
  detectEduShareLink,
  getConversationMessages,
  markConversationRead,
  openConversation,
  recallChatMessage,
  sendChatImage,
  sendChatMessage,
} from '../services/chatApi'
import { dedupeMessages, getInitials, mergeMessageUnique } from '../services/chatFormat'
import { blockUser, searchSocialUsers, unblockUser } from '../services/socialApi'

function FloatingComposeWindow({ onClose, onOpened }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setLoading(true)
      try {
        const res = await searchSocialUsers({ query: query.trim(), page: 0, size: 12 })
        if (active) setResults(res?.result?.items || [])
      } catch {
        if (active) setResults([])
      } finally {
        if (active) setLoading(false)
      }
    }, 180)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query])

  const handleSelectStudent = async (userId) => {
    if (busy) return
    setBusy(true)
    setErrorMsg('')
    try {
      const res = await openConversation(userId)
      if (res?.result) {
        onOpened(res.result)
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể mở cuộc trò chuyện.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="chat-dock-window" aria-label="Tin nhắn mới">
      <header className="chat-dock-window__header">
        <span className="chat-dock-window__title">Tin nhắn mới</span>
        <div className="chat-dock-window__controls">
          <button
            type="button"
            className="chat-dock-ctrl-btn"
            aria-label="Đóng cửa sổ tin nhắn mới"
            onClick={onClose}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>

      <div className="chat-dock-compose__to">
        <span>Đến:</span>
        <input
          type="search"
          placeholder="Tìm tên sinh viên..."
          aria-label="Tìm sinh viên để nhắn tin"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      </div>

      {errorMsg && <div className="chat-error-banner" style={{ margin: '8px 10px 0' }}>{errorMsg}</div>}

      <div className="chat-dock-compose__list">
        {loading ? (
          <div className="chat-empty-small">Đang tìm sinh viên...</div>
        ) : results.length === 0 ? (
          <div className="chat-empty-small">Không tìm thấy sinh viên phù hợp.</div>
        ) : (
          results.map((student) => (
            <button
              key={student.userId}
              type="button"
              className="chat-fb-row"
              disabled={busy}
              onClick={() => handleSelectStudent(student.userId)}
            >
              <span className="chat-avatar chat-avatar--sm">
                {student.avatarUrl ? <img src={student.avatarUrl} alt={student.fullName} /> : getInitials(student.fullName)}
              </span>
              <div className="chat-fb-row__body">
                <div className="chat-fb-row__name">{student.fullName}</div>
                <div className="chat-fb-row__sub">
                  {[student.facultyName, student.majorName].filter(Boolean).join(' · ') || 'Sinh viên HCMUTE'}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </section>
  )
}

function FloatingChatWindow({ conversation, onOpenImage }) {
  const navigate = useNavigate()
  const {
    closeChatWindow,
    toggleMinimizeChatWindow,
    updateWindowConversation,
    refreshSummary,
    subscribeChatEvent,
  } = useChat()

  const [messages, setMessages] = useState([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState('')
  const [imageFile, setImageFile] = useState(null)
  const [imagePreviewUrl, setImagePreviewUrl] = useState('')
  const [selectedShare, setSelectedShare] = useState(null)
  const [showShareModal, setShowShareModal] = useState(false)
  const [removeTarget, setRemoveTarget] = useState(null)
  const [removing, setRemoving] = useState(false)
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const fileInputRef = useRef(null)
  const endRef = useRef(null)
  const sendingRef = useRef(false)

  useEffect(() => {
    if (!imageFile || typeof URL === 'undefined' || !URL.createObjectURL) {
      setImagePreviewUrl('')
      return undefined
    }
    const url = URL.createObjectURL(imageFile)
    setImagePreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [imageFile])

  const loadMessages = useCallback(async (pageToLoad = 0, appendOlder = false) => {
    setLoading(true)
    try {
      const res = await getConversationMessages(conversation.id, { page: pageToLoad, size: 25 })
      const result = res?.result
      const chronological = [...(result?.items || [])].reverse()
      setMessages((prev) => dedupeMessages(appendOlder ? [...chronological, ...prev] : chronological))
      setPage(pageToLoad)
      setHasMore(Boolean(result?.hasNext))
      if (!appendOlder) {
        updateWindowConversation({ id: conversation.id, unreadCount: 0 })
        refreshSummary()
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải tin nhắn.')
    } finally {
      setLoading(false)
    }
  }, [conversation.id, refreshSummary, updateWindowConversation])

  useEffect(() => {
    loadMessages(0, false)
  }, [loadMessages])

  useEffect(() => {
    if (page === 0) {
      endRef.current?.scrollIntoView?.({ behavior: 'smooth' })
    }
  }, [messages.length, page])

  useEffect(() => {
    return subscribeChatEvent((event) => {
      if (!event?.type || event.conversationId !== conversation.id) return
      if (event.type === 'MESSAGE_CREATED' && event.message) {
        setMessages((prev) => mergeMessageUnique(prev, event.message))
        if (!event.message.mine && conversation.requestStatus === 'ACCEPTED') {
          markConversationRead(conversation.id).catch(() => {})
        }
      } else if (event.type === 'MESSAGE_RECALLED' && event.message) {
        setMessages((prev) => prev.map((m) => (m.id === event.message.id ? event.message : m)))
      } else if (event.type === 'MESSAGE_REMOVED_FOR_ME' && event.message) {
        setMessages((prev) => prev.filter((m) => m.id !== event.message.id))
      }
    })
  }, [subscribeChatEvent, conversation.id, conversation.requestStatus])

  const detectedLink = useMemo(() => {
    if (selectedShare) return null
    return detectEduShareLink(draft)
  }, [draft, selectedShare])

  const latestSeenMessageId = useMemo(() => {
    if (!conversation.peerLastReadAt) return null
    const readTime = new Date(conversation.peerLastReadAt).getTime()
    if (Number.isNaN(readTime)) return null
    let latestId = null
    for (const msg of messages) {
      if (msg.mine && new Date(msg.createdAt).getTime() <= readTime) {
        latestId = msg.id
      }
    }
    return latestId
  }, [messages, conversation.peerLastReadAt])

  const handleSend = async (event) => {
    if (event) event.preventDefault()
    if (!conversation.canSend || sending || sendingRef.current) return
    const trimmed = draft.trim()
    if (!trimmed && !imageFile && !selectedShare) return

    sendingRef.current = true
    setSending(true)
    setErrorMsg('')
    try {
      if (imageFile) {
        const captionForImage = selectedShare ? '' : trimmed
        const res = await sendChatImage(conversation.id, imageFile, captionForImage)
        if (res?.result) setMessages((prev) => mergeMessageUnique(prev, res.result))
        setImageFile(null)
        if (!selectedShare) setDraft('')
      }
      if (selectedShare || (!imageFile && trimmed)) {
        const res = await sendChatMessage(conversation.id, {
          content: trimmed || null,
          sharedDocumentId: selectedShare?.type === 'DOCUMENT' ? selectedShare.item.id : null,
          sharedQuizId: selectedShare?.type === 'QUIZ' ? selectedShare.item.id : null,
        })
        if (res?.result) setMessages((prev) => mergeMessageUnique(prev, res.result))
        setSelectedShare(null)
        setDraft('')
      }
      refreshSummary()
    } catch (err) {
      setErrorMsg(err?.message || 'Gửi tin nhắn thất bại.')
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  const handleConfirmRemove = async (scope) => {
    if (!removeTarget || removing) return
    setRemoving(true)
    setErrorMsg('')
    try {
      const res = await recallChatMessage(removeTarget.id, scope)
      if (scope === 'SELF') {
        setMessages((prev) => prev.filter((m) => m.id !== removeTarget.id))
      } else if (res?.result) {
        setMessages((prev) => prev.map((m) => (m.id === removeTarget.id ? res.result : m)))
      }
      setRemoveTarget(null)
      refreshSummary()
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể gỡ tin nhắn.')
    } finally {
      setRemoving(false)
    }
  }

  const handleAcceptRequest = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await acceptMessageRequest(conversation.id)
      if (res?.result) updateWindowConversation(res.result)
      refreshSummary()
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể chấp nhận tin nhắn chờ.')
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteRequest = async () => {
    if (busy) return
    setBusy(true)
    try {
      await deleteConversation(conversation.id)
      closeChatWindow(conversation.id)
      refreshSummary()
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể xóa đoạn chat.')
      setBusy(false)
    }
  }

  const handleBlockToggle = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (conversation.blockedByMe) {
        await unblockUser(conversation.peer.userId)
        updateWindowConversation({
          id: conversation.id,
          blockedByMe: false,
          canSend: true,
          cannotSendReason: null,
        })
      } else {
        await blockUser(conversation.peer.userId)
        updateWindowConversation({
          id: conversation.id,
          blockedByMe: true,
          canSend: false,
          cannotSendReason: 'Bạn đã chặn người dùng này. Hãy bỏ chặn để tiếp tục nhắn tin.',
        })
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể cập nhật trạng thái chặn.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="chat-dock-window" aria-label={`Đoạn chat với ${conversation.peer.fullName}`}>
      <header className="chat-dock-window__header">
        <Link
          to={`/users/${conversation.peer.userId}`}
          className="chat-dock-window__peer"
        >
          <span className="chat-avatar chat-avatar--sm">
            {conversation.peer.avatarUrl ? (
              <img src={conversation.peer.avatarUrl} alt={conversation.peer.fullName} />
            ) : (
              getInitials(conversation.peer.fullName)
            )}
          </span>
          <span className="chat-dock-window__name">{conversation.peer.fullName}</span>
        </Link>

        <div className="chat-dock-window__controls">
          <button
            type="button"
            className="chat-dock-ctrl-btn"
            title="Mở toàn trang"
            aria-label="Mở toàn trang"
            onClick={() => {
              closeChatWindow(conversation.id)
              navigate(`/messages?c=${encodeURIComponent(conversation.id)}`)
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
              <polyline points="15 3 21 3 21 9" />
              <polyline points="9 21 3 21 3 15" />
              <line x1="21" y1="3" x2="14" y2="10" />
              <line x1="3" y1="21" x2="10" y2="14" />
            </svg>
          </button>
          <button
            type="button"
            className="chat-dock-ctrl-btn"
            title="Thu nhỏ"
            aria-label={`Thu nhỏ đoạn chat với ${conversation.peer.fullName}`}
            onClick={() => toggleMinimizeChatWindow(conversation.id)}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <button
            type="button"
            className="chat-dock-ctrl-btn"
            title="Đóng đoạn chat"
            aria-label={`Đóng đoạn chat với ${conversation.peer.fullName}`}
            onClick={() => closeChatWindow(conversation.id)}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>

      <div className="chat-dock-window__body" role="log" aria-label={`Tin nhắn với ${conversation.peer.fullName}`}>
        <ChatMessageList
          messages={messages}
          peer={conversation.peer}
          latestSeenMessageId={latestSeenMessageId}
          loading={loading}
          hasMore={hasMore}
          onLoadMore={() => loadMessages(page + 1, true)}
          onRecall={(msg) => setRemoveTarget(msg)}
          onOpenImage={onOpenImage}
          compact
          endRef={endRef}
        />
      </div>

      {conversation.requestStatus === 'PENDING' ? (
        <div className="chat-dock-request">
          <div className="chat-dock-request__msg">
            Chấp nhận tin nhắn chờ từ <strong>{conversation.peer.fullName}</strong>?
          </div>
          <div className="chat-dock-request__btns">
            <button type="button" className="social-btn social-btn--primary social-btn--sm" disabled={busy} onClick={handleAcceptRequest}>
              Chấp nhận
            </button>
            <button type="button" className="social-btn social-btn--danger-ghost social-btn--sm" disabled={busy} onClick={handleDeleteRequest}>
              Xóa
            </button>
            <button type="button" className="social-btn social-btn--ghost social-btn--sm" disabled={busy} onClick={handleBlockToggle}>
              Chặn
            </button>
          </div>
        </div>
      ) : !conversation.canSend ? (
        <div className="chat-dock-locked">
          <span>{conversation.cannotSendReason || 'Không thể gửi tin nhắn.'}</span>
          {conversation.blockedByMe && (
            <button type="button" className="social-btn social-btn--secondary social-btn--sm" disabled={busy} onClick={handleBlockToggle}>
              Bỏ chặn
            </button>
          )}
        </div>
      ) : (
        <form className="chat-dock-composer" onSubmit={handleSend}>
          {errorMsg && <div className="chat-error-banner">{errorMsg}</div>}

          {(imageFile || selectedShare || detectedLink) && (
            <div className="chat-composer__previews">
              {imageFile && (
                <span className="chat-attachment-chip">
                  {imagePreviewUrl && <img src={imagePreviewUrl} alt={imageFile.name} />}
                  <span>{imageFile.name}</span>
                  <button type="button" aria-label="Gỡ ảnh đính kèm" onClick={() => setImageFile(null)}>×</button>
                </span>
              )}
              {selectedShare && (
                <span className="chat-attachment-chip">
                  <span>{selectedShare.type === 'DOCUMENT' ? 'Tài liệu:' : 'Quiz:'} <strong>{selectedShare.item.title}</strong></span>
                  <button type="button" aria-label="Gỡ mục chia sẻ" onClick={() => setSelectedShare(null)}>×</button>
                </span>
              )}
              {detectedLink && (
                <span className="chat-attachment-chip">
                  <span>Nhận diện liên kết {detectedLink.type === 'DOCUMENT' ? 'Tài liệu' : 'Quiz'}</span>
                </span>
              )}
            </div>
          )}

          <div className="chat-dock-composer__row">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) setImageFile(f)
                e.target.value = ''
              }}
            />
            <button
              type="button"
              className="chat-composer-icon-btn"
              title="Gửi ảnh"
              aria-label="Đính kèm ảnh"
              onClick={() => fileInputRef.current?.click()}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </button>
            <button
              type="button"
              className="chat-composer-icon-btn"
              title="Chia sẻ tài liệu hoặc Quiz"
              aria-label="Chia sẻ tài liệu hoặc Quiz"
              onClick={() => setShowShareModal(true)}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </button>

            <input
              type="text"
              className="chat-dock-composer__pill"
              placeholder="Tin nhắn"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />

            <button
              type="submit"
              className="chat-composer-send-btn"
              aria-label="Gửi"
              disabled={sending || (!draft.trim() && !imageFile && !selectedShare)}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </button>
          </div>
        </form>
      )}

      <ChatShareModal
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        onSelect={(share) => setSelectedShare(share)}
      />

      <ChatRemoveMessageModal
        message={removeTarget}
        busy={removing}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleConfirmRemove}
      />
    </section>
  )
}

export default function ChatDock({ authenticated = false }) {
  const location = useLocation()
  const {
    openWindows,
    composeOpen,
    openChatWindow,
    closeChatWindow,
    toggleMinimizeChatWindow,
    openComposeWindow,
    closeComposeWindow,
  } = useChat()

  const [lightboxUrl, setLightboxUrl] = useState('')

  if (!authenticated || location.pathname.startsWith('/messages')) {
    return null
  }

  const expandedWindows = openWindows.filter((w) => !w.minimized)
  const minimizedWindows = openWindows.filter((w) => w.minimized)

  return (
    <>
      <div className="chat-dock" aria-label="Cửa sổ trò chuyện nhanh">
        <div className="chat-dock__windows">
          {composeOpen && (
            <FloatingComposeWindow
              onClose={closeComposeWindow}
              onOpened={(conv) => openChatWindow(conv)}
            />
          )}

          {expandedWindows.map(({ conversation }) => (
            <FloatingChatWindow
              key={conversation.id}
              conversation={conversation}
              onOpenImage={(url) => setLightboxUrl(url)}
            />
          ))}
        </div>

        <div className="chat-dock__rail">
          {minimizedWindows.map(({ conversation }) => (
            <div key={conversation.id} className="chat-head-wrap">
              <button
                type="button"
                className="chat-head-btn"
                title={conversation.peer.fullName}
                aria-label={`Mở đoạn chat với ${conversation.peer.fullName}`}
                onClick={() => toggleMinimizeChatWindow(conversation.id)}
              >
                {conversation.peer.avatarUrl ? (
                  <img src={conversation.peer.avatarUrl} alt={conversation.peer.fullName} />
                ) : (
                  <span>{getInitials(conversation.peer.fullName)}</span>
                )}
                {conversation.unreadCount > 0 && (
                  <span className="chat-head-btn__badge">
                    {conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                className="chat-head-close"
                aria-label={`Đóng bong bóng chat ${conversation.peer.fullName}`}
                onClick={() => closeChatWindow(conversation.id)}
              >
                ×
              </button>
            </div>
          ))}

          <button
            type="button"
            className="chat-compose-fab"
            title="Tin nhắn mới"
            aria-label="Tin nhắn mới"
            onClick={openComposeWindow}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
          </button>
        </div>
      </div>

      {lightboxUrl && (
        <div
          className="chat-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh phóng to"
          onClick={() => setLightboxUrl('')}
        >
          <img src={lightboxUrl} alt="Ảnh phóng to" onClick={(e) => e.stopPropagation()} />
          <button
            type="button"
            className="social-btn social-btn--secondary"
            onClick={() => setLightboxUrl('')}
          >
            Đóng
          </button>
        </div>
      )}
    </>
  )
}
