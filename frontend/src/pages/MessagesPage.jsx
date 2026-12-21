import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import useMediaQuery from '../hooks/useMediaQuery'
import ChatMessageList from '../components/ChatMessageList'
import { useChat } from '../components/ChatProvider'
import ChatRemoveMessageModal from '../components/ChatRemoveMessageModal'
import ChatShareModal from '../components/ChatShareModal'
import {
  acceptMessageRequest,
  deleteConversation,
  detectEduShareLink,
  getConversationMessages,
  getConversations,
  markConversationRead,
  openConversation,
  recallChatMessage,
  sendChatImage,
  sendChatMessage,
} from '../services/chatApi'
import { dedupeMessages, formatRelativeChatTime, getInitials, mergeMessageUnique } from '../services/chatFormat'
import { blockUser, searchSocialUsers, sendFriendRequest, unblockUser } from '../services/socialApi'
import '../styles/social.css'
import '../styles/chat.css'

function Avatar({ name, avatarUrl, size = 'md' }) {
  return (
    <span className={`chat-avatar chat-avatar--${size}`}>
      {avatarUrl ? <img src={avatarUrl} alt={name} /> : getInitials(name)}
    </span>
  )
}

export default function MessagesPage({ authenticated, currentUser, onLogout }) {
  const compactActions = useMediaQuery('(max-width: 1024px)') && 'popover' in HTMLElement.prototype
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedConversationId = searchParams.get('c') || ''
  const requestedNewModal = searchParams.get('new') === '1'
  const {
    pendingRequestCount,
    refreshSummary,
    subscribeChatEvent,
  } = useChat()

  const [activeTab, setActiveTab] = useState('all')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [conversations, setConversations] = useState([])
  const [loadingConversations, setLoadingConversations] = useState(true)
  const [selectedConversationId, setSelectedConversationId] = useState(requestedConversationId)
  const [extraConversation, setExtraConversation] = useState(null)

  const [messages, setMessages] = useState([])
  const [messagePage, setMessagePage] = useState(0)
  const [hasMoreMessages, setHasMoreMessages] = useState(false)
  const [loadingMessages, setLoadingMessages] = useState(false)

  const [draft, setDraft] = useState('')
  const [imageFile, setImageFile] = useState(null)
  const [imagePreviewUrl, setImagePreviewUrl] = useState('')
  const [selectedShare, setSelectedShare] = useState(null)
  const [sending, setSending] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const [showNewModal, setShowNewModal] = useState(requestedNewModal)
  const [userSearchQuery, setUserSearchQuery] = useState('')
  const [userSearchResults, setUserSearchResults] = useState([])
  const [loadingUsers, setLoadingUsers] = useState(false)

  const [showShareModal, setShowShareModal] = useState(false)
  const [removeTarget, setRemoveTarget] = useState(null)
  const [removingMessage, setRemovingMessage] = useState(false)
  const [confirmState, setConfirmState] = useState(null)
  const [lightboxUrl, setLightboxUrl] = useState('')

  const fileInputRef = useRef(null)
  const threadEndRef = useRef(null)
  const sendingRef = useRef(false)

  const activeBox = activeTab === 'requests' ? 'requests' : 'inbox'

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    if (requestedNewModal) {
      setShowNewModal(true)
    }
  }, [requestedNewModal])

  useEffect(() => {
    if (!imageFile || typeof URL === 'undefined' || !URL.createObjectURL) {
      setImagePreviewUrl('')
      return undefined
    }
    const url = URL.createObjectURL(imageFile)
    setImagePreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [imageFile])

  const loadConversations = useCallback(async (boxToLoad = activeBox, queryValue = debouncedQuery) => {
    setLoadingConversations(true)
    try {
      const response = await getConversations({ box: boxToLoad, query: queryValue, page: 0, size: 30 })
      const items = response?.result?.items || []
      setConversations(items)

      if (requestedConversationId && !items.some((item) => item.id === requestedConversationId) && !queryValue) {
        const otherBox = boxToLoad === 'inbox' ? 'requests' : 'inbox'
        const altResponse = await getConversations({ box: otherBox, query: '', page: 0, size: 30 })
        const altItems = altResponse?.result?.items || []
        const foundInAlt = altItems.find((item) => item.id === requestedConversationId)
        if (foundInAlt) {
          setActiveTab(otherBox === 'requests' ? 'requests' : 'all')
          setConversations(altItems)
        }
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải danh sách cuộc trò chuyện.')
    } finally {
      setLoadingConversations(false)
    }
  }, [activeBox, debouncedQuery, requestedConversationId])

  useEffect(() => {
    loadConversations(activeBox, debouncedQuery)
  }, [activeBox, debouncedQuery, loadConversations])

  useEffect(() => {
    if (requestedConversationId) {
      setSelectedConversationId(requestedConversationId)
    }
  }, [requestedConversationId])

  const visibleConversations = useMemo(() => {
    if (activeTab === 'unread') {
      return conversations.filter((conv) => conv.unreadCount > 0)
    }
    return conversations
  }, [conversations, activeTab])

  const activeConversation = useMemo(() => {
    const inList = conversations.find((c) => c.id === selectedConversationId)
    if (inList) return inList
    if (extraConversation && extraConversation.id === selectedConversationId) return extraConversation
    return null
  }, [conversations, extraConversation, selectedConversationId])

  const loadMessages = useCallback(async (conversationId, page = 0, appendOlder = false) => {
    if (!conversationId) {
      setMessages([])
      setHasMoreMessages(false)
      return
    }
    setLoadingMessages(true)
    try {
      const response = await getConversationMessages(conversationId, { page, size: 30 })
      const result = response?.result
      const chronological = [...(result?.items || [])].reverse()
      setMessages((prev) => dedupeMessages(appendOlder ? [...chronological, ...prev] : chronological))
      setMessagePage(page)
      setHasMoreMessages(Boolean(result?.hasNext))

      if (!appendOlder) {
        setConversations((prev) =>
          prev.map((item) => (item.id === conversationId ? { ...item, unreadCount: 0 } : item)),
        )
        refreshSummary()
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải tin nhắn.')
    } finally {
      setLoadingMessages(false)
    }
  }, [refreshSummary])

  useEffect(() => {
    if (selectedConversationId) {
      loadMessages(selectedConversationId, 0, false)
    } else {
      setMessages([])
      setHasMoreMessages(false)
    }
  }, [selectedConversationId, loadMessages])

  useEffect(() => {
    if (messagePage === 0) {
      threadEndRef.current?.scrollIntoView?.({ behavior: 'smooth' })
    }
  }, [messages.length, messagePage])

  useEffect(() => {
    return subscribeChatEvent((event) => {
      if (!event?.type) return
      if (event.type === 'MESSAGE_CREATED') {
        if (event.conversationId === selectedConversationId && event.message) {
          setMessages((prev) => mergeMessageUnique(prev, event.message))
          if (!event.message.mine && activeConversation?.requestStatus === 'ACCEPTED') {
            markConversationRead(event.conversationId).catch(() => {})
          }
        }
        loadConversations(activeBox, debouncedQuery)
      } else if (event.type === 'MESSAGE_RECALLED' && event.message) {
        if (event.conversationId === selectedConversationId) {
          setMessages((prev) => prev.map((m) => (m.id === event.message.id ? event.message : m)))
        }
        loadConversations(activeBox, debouncedQuery)
      } else if (event.type === 'MESSAGE_REMOVED_FOR_ME' && event.message) {
        if (event.conversationId === selectedConversationId) {
          setMessages((prev) => prev.filter((m) => m.id !== event.message.id))
        }
        loadConversations(activeBox, debouncedQuery)
      } else if (event.type === 'MESSAGE_READ') {
        if (event.conversationId === selectedConversationId && event.lastReadAt) {
          setConversations((prev) =>
            prev.map((item) =>
              item.id === event.conversationId ? { ...item, peerLastReadAt: event.lastReadAt } : item,
            ),
          )
        }
      } else if (event.type === 'REQUEST_ACCEPTED') {
        loadConversations(activeBox, debouncedQuery)
      }
    })
  }, [
    subscribeChatEvent,
    selectedConversationId,
    activeConversation?.requestStatus,
    activeBox,
    debouncedQuery,
    loadConversations,
  ])

  useEffect(() => {
    if (!showNewModal) return undefined
    let active = true
    const timer = window.setTimeout(async () => {
      setLoadingUsers(true)
      try {
        const res = await searchSocialUsers({ query: userSearchQuery.trim(), page: 0, size: 15 })
        if (active) {
          setUserSearchResults(res?.result?.items || [])
        }
      } catch {
        if (active) setUserSearchResults([])
      } finally {
        if (active) setLoadingUsers(false)
      }
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [showNewModal, userSearchQuery])

  const selectConversation = (conv) => {
    setErrorMsg('')
    setSelectedConversationId(conv.id)
    setSearchParams({ c: conv.id }, { replace: true })
  }

  const handleOpenConversationWithUser = async (targetUserId) => {
    setActionBusy(true)
    setErrorMsg('')
    try {
      const res = await openConversation(targetUserId)
      const conv = res?.result
      if (conv) {
        setShowNewModal(false)
        setActiveTab(conv.requestStatus === 'PENDING' ? 'requests' : 'all')
        setExtraConversation(conv)
        setConversations((prev) => [conv, ...prev.filter((item) => item.id !== conv.id)])
        selectConversation(conv)
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể mở cuộc trò chuyện với sinh viên này.')
    } finally {
      setActionBusy(false)
    }
  }

  const detectedLink = useMemo(() => {
    if (selectedShare) return null
    return detectEduShareLink(draft)
  }, [draft, selectedShare])

  const handleSend = async (event) => {
    if (event) event.preventDefault()
    if (!activeConversation || !activeConversation.canSend || sending || sendingRef.current) return
    const trimmed = draft.trim()
    if (!trimmed && !imageFile && !selectedShare) return

    sendingRef.current = true
    setSending(true)
    setErrorMsg('')
    try {
      if (imageFile) {
        const captionForImage = selectedShare ? '' : trimmed
        const res = await sendChatImage(activeConversation.id, imageFile, captionForImage)
        if (res?.result) {
          setMessages((prev) => mergeMessageUnique(prev, res.result))
        }
        setImageFile(null)
        if (!selectedShare) setDraft('')
      }

      if (selectedShare || (!imageFile && trimmed)) {
        const payload = {
          content: trimmed || null,
          sharedDocumentId: selectedShare?.type === 'DOCUMENT' ? selectedShare.item.id : null,
          sharedQuizId: selectedShare?.type === 'QUIZ' ? selectedShare.item.id : null,
        }
        const res = await sendChatMessage(activeConversation.id, payload)
        if (res?.result) {
          setMessages((prev) => mergeMessageUnique(prev, res.result))
        }
        setSelectedShare(null)
        setDraft('')
      }

      await loadConversations(activeBox, debouncedQuery)
      refreshSummary()
    } catch (err) {
      setErrorMsg(err?.message || 'Gửi tin nhắn thất bại.')
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  const handleAcceptRequest = async () => {
    if (!activeConversation || actionBusy) return
    setActionBusy(true)
    setErrorMsg('')
    try {
      const res = await acceptMessageRequest(activeConversation.id)
      const updated = res?.result
      setActiveTab('all')
      if (updated) {
        setExtraConversation(updated)
      }
      await loadConversations('inbox', '')
      refreshSummary()
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể chấp nhận tin nhắn chờ.')
    } finally {
      setActionBusy(false)
    }
  }

  const handleDeleteConversation = async (convId) => {
    setActionBusy(true)
    setErrorMsg('')
    try {
      await deleteConversation(convId)
      setConversations((prev) => prev.filter((c) => c.id !== convId))
      if (selectedConversationId === convId) {
        setSelectedConversationId('')
        setSearchParams({}, { replace: true })
        setMessages([])
      }
      refreshSummary()
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể xóa cuộc trò chuyện.')
    } finally {
      setActionBusy(false)
      setConfirmState(null)
    }
  }

  const handleBlockToggle = async () => {
    if (!activeConversation || actionBusy) return
    const peerId = activeConversation.peer.userId
    setActionBusy(true)
    setErrorMsg('')
    try {
      if (activeConversation.blockedByMe) {
        await unblockUser(peerId)
      } else {
        await blockUser(peerId)
      }
      await loadConversations(activeBox, debouncedQuery)
      if (extraConversation?.id === activeConversation.id) {
        const res = await getConversations({ box: activeBox, page: 0, size: 30 })
        const found = (res?.result?.items || []).find((i) => i.id === activeConversation.id)
        if (found) setExtraConversation(found)
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể cập nhật trạng thái chặn.')
    } finally {
      setActionBusy(false)
      setConfirmState(null)
    }
  }

  const handleAddFriendFromChat = async () => {
    if (!activeConversation || actionBusy) return
    setActionBusy(true)
    setErrorMsg('')
    try {
      await sendFriendRequest(activeConversation.peer.userId)
      await loadConversations(activeBox, debouncedQuery)
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể gửi lời mời kết bạn.')
    } finally {
      setActionBusy(false)
    }
  }

  const handleConfirmRemoveMessage = async (scope) => {
    if (!removeTarget || removingMessage) return
    setRemovingMessage(true)
    setErrorMsg('')
    try {
      const res = await recallChatMessage(removeTarget.id, scope)
      if (scope === 'SELF') {
        setMessages((prev) => prev.filter((m) => m.id !== removeTarget.id))
      } else if (res?.result) {
        setMessages((prev) => prev.map((m) => (m.id === removeTarget.id ? res.result : m)))
      }
      setRemoveTarget(null)
      await loadConversations(activeBox, debouncedQuery)
      refreshSummary()
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể gỡ tin nhắn.')
    } finally {
      setRemovingMessage(false)
    }
  }

  const latestSeenMessageId = useMemo(() => {
    if (!activeConversation?.peerLastReadAt) return null
    const readTime = new Date(activeConversation.peerLastReadAt).getTime()
    if (Number.isNaN(readTime)) return null
    let latestId = null
    for (const msg of messages) {
      if (msg.mine && new Date(msg.createdAt).getTime() <= readTime) {
        latestId = msg.id
      }
    }
    return latestId
  }, [messages, activeConversation?.peerLastReadAt])

  return (
    <div className="chat-page">
      <HomeHeader
        activePage="messages"
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
      />

      <main id="main-content" className="chat-main">
        <div className={`chat-shell${selectedConversationId ? ' is-thread-open' : ''}`}>
          {/* Left card */}
          <aside className="chat-sidebar" aria-label="Danh sách đoạn chat">
            <div className="chat-sidebar__header">
              <h1>Đoạn chat</h1>
              <button
                type="button"
                className="chat-icon-circle-btn"
                title="Tin nhắn mới"
                aria-label="Tin nhắn mới"
                onClick={() => setShowNewModal(true)}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              </button>
            </div>

            <div className="chat-search-wrap">
              <div className="chat-pill-search">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="search"
                  className="chat-pill-search__input"
                  placeholder="Tìm kiếm đoạn chat"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  aria-label="Tìm kiếm đoạn chat"
                />
              </div>
            </div>

            <div className="chat-pill-tabs" role="tablist" aria-label="Hộp thư tin nhắn">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'all'}
                className={`chat-pill-tab${activeTab === 'all' ? ' is-active' : ''}`}
                onClick={() => setActiveTab('all')}
              >
                Tất cả
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'unread'}
                className={`chat-pill-tab${activeTab === 'unread' ? ' is-active' : ''}`}
                onClick={() => setActiveTab('unread')}
              >
                Chưa đọc
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'requests'}
                className={`chat-pill-tab${activeTab === 'requests' ? ' is-active' : ''}`}
                onClick={() => setActiveTab('requests')}
              >
                <span>Tin nhắn chờ</span>
                {pendingRequestCount > 0 && <span className="chat-tab__badge">{pendingRequestCount}</span>}
              </button>
            </div>

            <div className="chat-conversation-list">
              {loadingConversations && visibleConversations.length === 0 ? (
                <div className="chat-empty-small">Đang tải đoạn chat...</div>
              ) : visibleConversations.length === 0 ? (
                <div className="chat-empty-small">
                  {activeTab === 'requests'
                    ? 'Không có tin nhắn chờ nào.'
                    : activeTab === 'unread'
                      ? 'Bạn đã đọc tất cả tin nhắn.'
                      : 'Chưa có đoạn chat nào.'}
                </div>
              ) : (
                visibleConversations.map((conv) => {
                  const isOwnLast = currentUser?.id && conv.lastMessageSenderId === currentUser.id
                  const previewText = conv.lastMessagePreview
                    ? `${isOwnLast ? 'Bạn: ' : ''}${conv.lastMessagePreview}`
                    : 'Bắt đầu đoạn chat'
                  const timeText = formatRelativeChatTime(conv.lastMessageAt)
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      className={`chat-fb-row${conv.id === selectedConversationId ? ' is-selected' : ''}${conv.unreadCount > 0 ? ' has-unread' : ''}`}
                      onClick={() => selectConversation(conv)}
                    >
                      <Avatar name={conv.peer.fullName} avatarUrl={conv.peer.avatarUrl} size="lg" />
                      <div className="chat-fb-row__body">
                        <div className="chat-fb-row__name">{conv.peer.fullName}</div>
                        <div className="chat-fb-row__sub">
                          <span className="chat-fb-row__preview">{previewText}</span>
                          {timeText && <span className="chat-fb-row__time"> · {timeText}</span>}
                        </div>
                      </div>
                      {conv.unreadCount > 0 && (
                        <span className="chat-unread-dot" aria-label={`${conv.unreadCount} tin chưa đọc`} />
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </aside>

          {/* Right card */}
          <section className="chat-thread" aria-label="Nội dung đoạn chat">
            {!activeConversation ? (
              <div className="chat-thread__empty">
                <div className="chat-empty-icon" aria-hidden="true">
                  <svg width="56" height="56" viewBox="0 0 64 64" fill="none">
                    <path
                      d="M32 10C18.745 10 8 19.402 8 31c0 6.53 3.414 12.357 8.768 16.212L14.5 55l8.862-4.294A26.78 26.78 0 0 0 32 52c13.255 0 24-9.402 24-21S45.255 10 32 10Z"
                      fill="#e4e6eb"
                    />
                    <circle cx="23" cy="31" r="3" fill="#8a8d91" />
                    <circle cx="32" cy="31" r="3" fill="#8a8d91" />
                    <circle cx="41" cy="31" r="3" fill="#0071e3" />
                  </svg>
                </div>
                <h2>Chưa chọn đoạn chat nào</h2>
                <p>Chọn một cuộc trò chuyện bên trái hoặc tạo tin nhắn mới để trao đổi và chia sẻ tài liệu EduShare.</p>
                <button
                  type="button"
                  className="social-btn social-btn--primary"
                  onClick={() => setShowNewModal(true)}
                >
                  Tạo tin nhắn mới
                </button>
              </div>
            ) : (
              <>
                <header className="chat-thread__header">
                  <div className="chat-thread__peer-wrap">
                    <button
                      type="button"
                      className="chat-back-btn"
                      aria-label="Quay lại danh sách"
                      onClick={() => {
                        setSelectedConversationId('')
                        setSearchParams({}, { replace: true })
                      }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                        <polyline points="15 18 9 12 15 6" />
                      </svg>
                    </button>

                    <Link className="chat-peer-link" to={`/users/${activeConversation.peer.userId}`}>
                      <Avatar name={activeConversation.peer.fullName} avatarUrl={activeConversation.peer.avatarUrl} size="md" />
                      <div className="chat-peer-link__meta">
                        <div className="chat-peer-link__name-row">
                          <span className="chat-peer-link__name">{activeConversation.peer.fullName}</span>
                          {activeConversation.peer.relationshipStatus === 'FRIENDS' && (
                            <span className="chat-friend-badge">Bạn bè</span>
                          )}
                        </div>
                        <div className="chat-peer-link__sub">
                          {[activeConversation.peer.facultyName, activeConversation.peer.majorName].filter(Boolean).join(' · ') || 'Sinh viên EduShare'}
                        </div>
                      </div>
                    </Link>
                  </div>

                  {compactActions && (
                    <button type="button" className="chat-icon-circle-btn" popoverTarget="chat-thread-actions"
                      aria-label="Tùy chọn cuộc trò chuyện">
                      <span aria-hidden="true">•••</span>
                    </button>
                  )}
                  <div
                    id="chat-thread-actions"
                    className="chat-thread__actions"
                    popover={compactActions ? 'auto' : undefined}
                    onClick={(event) => {
                      if (compactActions && event.target.closest('button')) event.currentTarget.hidePopover()
                    }}
                  >
                    {activeConversation.peer.relationshipStatus === 'NONE'
                      && !activeConversation.blockedByMe
                      && !activeConversation.blockedByPeer && (
                      <button
                        type="button"
                        className="social-btn social-btn--secondary social-btn--sm"
                        disabled={actionBusy}
                        onClick={handleAddFriendFromChat}
                      >
                        Kết bạn
                      </button>
                    )}

                    {activeConversation.blockedByMe ? (
                      <button
                        type="button"
                        className="social-btn social-btn--secondary social-btn--sm"
                        disabled={actionBusy}
                        onClick={handleBlockToggle}
                      >
                        Bỏ chặn
                      </button>
                    ) : !activeConversation.blockedByPeer && (
                      <button
                        type="button"
                        className="social-btn social-btn--ghost social-btn--sm"
                        disabled={actionBusy}
                        onClick={() =>
                          setConfirmState({
                            title: 'Chặn sinh viên này?',
                            description: `Bạn và ${activeConversation.peer.fullName} sẽ không thể nhắn tin cho nhau cho đến khi bạn bỏ chặn.`,
                            confirmLabel: 'Chặn',
                            onConfirm: handleBlockToggle,
                          })
                        }
                      >
                        Chặn
                      </button>
                    )}

                    <button
                      type="button"
                      className="social-btn social-btn--danger-ghost social-btn--sm"
                      disabled={actionBusy}
                      onClick={() =>
                        setConfirmState({
                          title: 'Xóa cuộc trò chuyện?',
                          description: 'Đoạn chat này sẽ bị xóa khỏi danh sách tin nhắn của bạn. Người kia vẫn giữ bản sao phía họ.',
                          confirmLabel: 'Xóa đoạn chat',
                          onConfirm: () => handleDeleteConversation(activeConversation.id),
                        })
                      }
                    >
                      Xóa đoạn chat
                    </button>
                  </div>
                </header>

                <div className="chat-messages" role="log" aria-label="Lịch sử tin nhắn">
                  <ChatMessageList
                    messages={messages}
                    peer={activeConversation.peer}
                    latestSeenMessageId={latestSeenMessageId}
                    loading={loadingMessages}
                    hasMore={hasMoreMessages}
                    onLoadMore={() => loadMessages(activeConversation.id, messagePage + 1, true)}
                    onRecall={(msg) => setRemoveTarget(msg)}
                    onOpenImage={(url) => setLightboxUrl(url)}
                    endRef={threadEndRef}
                  />
                </div>

                {activeConversation.requestStatus === 'PENDING' ? (
                  <div className="chat-request-bar">
                    <div className="chat-request-bar__text">
                      <strong>{activeConversation.peer.fullName}</strong> muốn nhắn tin cho bạn. Chấp nhận để chuyển vào danh sách đoạn chat chính và trả lời.
                    </div>
                    <div className="chat-request-bar__actions">
                      <button
                        type="button"
                        className="social-btn social-btn--primary social-btn--sm"
                        disabled={actionBusy}
                        onClick={handleAcceptRequest}
                      >
                        Chấp nhận
                      </button>
                      <button
                        type="button"
                        className="social-btn social-btn--danger-ghost social-btn--sm"
                        disabled={actionBusy}
                        onClick={() => handleDeleteConversation(activeConversation.id)}
                      >
                        Xóa
                      </button>
                      <button
                        type="button"
                        className="social-btn social-btn--ghost social-btn--sm"
                        disabled={actionBusy}
                        onClick={handleBlockToggle}
                      >
                        Chặn
                      </button>
                    </div>
                  </div>
                ) : !activeConversation.canSend ? (
                  <div className="chat-locked-bar">
                    <span>{activeConversation.cannotSendReason || 'Bạn không thể gửi tin nhắn trong cuộc trò chuyện này.'}</span>
                    {activeConversation.blockedByMe && (
                      <button
                        type="button"
                        className="social-btn social-btn--secondary social-btn--sm"
                        disabled={actionBusy}
                        onClick={handleBlockToggle}
                      >
                        Bỏ chặn
                      </button>
                    )}
                  </div>
                ) : (
                  <form className="chat-composer" onSubmit={handleSend}>
                    {errorMsg && <div className="chat-error-banner" role="alert">{errorMsg}</div>}

                    {(imageFile || selectedShare || detectedLink) && (
                      <div className="chat-composer__previews">
                        {imageFile && (
                          <span className="chat-attachment-chip">
                            {imagePreviewUrl && <img src={imagePreviewUrl} alt={imageFile.name} />}
                            <span>{imageFile.name}</span>
                            <button
                              type="button"
                              aria-label="Gỡ ảnh đính kèm"
                              onClick={() => setImageFile(null)}
                            >
                              ×
                            </button>
                          </span>
                        )}

                        {selectedShare && (
                          <span className="chat-attachment-chip">
                            <span>
                              {selectedShare.type === 'DOCUMENT' ? 'Tài liệu:' : 'Bộ Quiz:'}{' '}
                              <strong>{selectedShare.item.title}</strong>
                            </span>
                            <button
                              type="button"
                              aria-label="Gỡ mục chia sẻ"
                              onClick={() => setSelectedShare(null)}
                            >
                              ×
                            </button>
                          </span>
                        )}

                        {detectedLink && (
                          <span className="chat-attachment-chip">
                            <span>
                              Đã nhận diện liên kết{' '}
                              {detectedLink.type === 'DOCUMENT' ? 'Tài liệu' : 'Bộ Quiz'} — sẽ hiển thị thẻ xem trước
                            </span>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="chat-composer__row">
                      <div className="chat-composer__tools">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          hidden
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) setImageFile(file)
                            e.target.value = ''
                          }}
                        />
                        <button
                          type="button"
                          className="chat-composer-icon-btn"
                          title="Gửi hình ảnh"
                          aria-label="Đính kèm ảnh"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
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
                          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                            <polyline points="14 2 14 8 20 8" />
                          </svg>
                        </button>
                      </div>

                      <textarea
                        rows={1}
                        className="chat-composer__input"
                        placeholder="Aa"
                        aria-label="Nhập tin nhắn hoặc dán liên kết tài liệu / quiz"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
                            e.preventDefault()
                            handleSend()
                          }
                        }}
                      />

                      <button
                        type="submit"
                        className="chat-composer-send-btn"
                        aria-label="Gửi"
                        disabled={sending || (!draft.trim() && !imageFile && !selectedShare)}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                        </svg>
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {/* New Conversation Modal */}
      {showNewModal && (
        <div className="social-modal-backdrop" role="dialog" aria-modal="true" aria-label="Tin nhắn mới">
          <div className="social-modal">
            <div className="social-modal__header">
              <h2>Tin nhắn mới</h2>
              <button
                type="button"
                className="social-btn social-btn--ghost social-btn--sm"
                onClick={() => {
                  setShowNewModal(false)
                  if (requestedNewModal) {
                    const next = new URLSearchParams(searchParams)
                    next.delete('new')
                    setSearchParams(next, { replace: true })
                  }
                }}
              >
                Đóng
              </button>
            </div>
            <input
              type="search"
              className="chat-pill-search-input"
              placeholder="Tìm tên sinh viên để nhắn tin..."
              value={userSearchQuery}
              onChange={(e) => setUserSearchQuery(e.target.value)}
              autoFocus
            />
            <div className="chat-picker-list">
              {loadingUsers ? (
                <div className="chat-empty-small">Đang tìm sinh viên...</div>
              ) : userSearchResults.length === 0 ? (
                <div className="chat-empty-small">Không tìm thấy sinh viên phù hợp.</div>
              ) : (
                userSearchResults.map((student) => (
                  <button
                    key={student.userId}
                    type="button"
                    className="chat-picker-item"
                    disabled={actionBusy}
                    onClick={() => handleOpenConversationWithUser(student.userId)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Avatar name={student.fullName} avatarUrl={student.avatarUrl} size="sm" />
                      <div>
                        <div className="chat-picker-item__title">{student.fullName}</div>
                        <div className="chat-picker-item__meta">
                          {[student.facultyName, student.majorName].filter(Boolean).join(' · ') || 'Sinh viên HCMUTE'}
                        </div>
                      </div>
                    </div>
                    <span className="social-btn social-btn--secondary social-btn--sm">Nhắn tin</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share Document / Quiz Modal */}
      <ChatShareModal
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        onSelect={(share) => setSelectedShare(share)}
      />

      <ChatRemoveMessageModal
        message={removeTarget}
        busy={removingMessage}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleConfirmRemoveMessage}
      />

      {/* Confirmation Dialog */}
      {confirmState && (
        <div className="social-modal-backdrop" role="dialog" aria-modal="true" aria-label={confirmState.title}>
          <div className="social-modal">
            <div className="social-modal__header">
              <h2>{confirmState.title}</h2>
            </div>
            <p className="social-modal__desc">{confirmState.description}</p>
            <div className="social-modal__actions">
              <button
                type="button"
                className="social-btn social-btn--ghost"
                disabled={actionBusy}
                onClick={() => setConfirmState(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="social-btn social-btn--danger"
                disabled={actionBusy}
                onClick={confirmState.onConfirm}
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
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
    </div>
  )
}
