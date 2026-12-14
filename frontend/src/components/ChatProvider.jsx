import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createChatSocket, getChatSummary } from '../services/chatApi'

const MAX_EXPANDED_WINDOWS = 3

const ChatContext = createContext({
  unreadInboxCount: 0,
  pendingRequestCount: 0,
  totalUnread: 0,
  hasChatDock: false,
  openWindows: [],
  composeOpen: false,
  refreshSummary: async () => {},
  subscribeChatEvent: () => () => {},
  openChatWindow: () => {},
  closeChatWindow: () => {},
  toggleMinimizeChatWindow: () => {},
  updateWindowConversation: () => {},
  openComposeWindow: () => {},
  closeComposeWindow: () => {},
})

function enforceMaxExpanded(windows, focusId) {
  let expandedCount = windows.filter((w) => !w.minimized).length
  if (expandedCount <= MAX_EXPANDED_WINDOWS) return windows
  return windows.map((w) => {
    if (expandedCount > MAX_EXPANDED_WINDOWS && !w.minimized && w.conversation.id !== focusId) {
      expandedCount -= 1
      return { ...w, minimized: true }
    }
    return w
  })
}

export function ChatProvider({ authenticated = false, children }) {
  const [summary, setSummary] = useState({ unreadInboxCount: 0, pendingRequestCount: 0 })
  const [openWindows, setOpenWindows] = useState([])
  const [composeOpen, setComposeOpen] = useState(false)
  const reconnectTimer = useRef(null)
  const listenersRef = useRef(new Set())

  const refreshSummary = useCallback(async () => {
    if (!authenticated) return
    try {
      const response = await getChatSummary()
      if (response?.result) {
        setSummary({
          unreadInboxCount: response.result.unreadInboxCount ?? 0,
          pendingRequestCount: response.result.pendingRequestCount ?? 0,
        })
      }
    } catch {
      // Summary badge stays non-blocking on transient errors.
    }
  }, [authenticated])

  const subscribeChatEvent = useCallback((listener) => {
    listenersRef.current.add(listener)
    return () => {
      listenersRef.current.delete(listener)
    }
  }, [])

  const openChatWindow = useCallback((conversation) => {
    if (!conversation?.id) return
    setComposeOpen(false)
    setOpenWindows((prev) => {
      const exists = prev.some((w) => w.conversation.id === conversation.id)
      const next = exists
        ? prev.map((w) =>
          w.conversation.id === conversation.id
            ? { conversation: { ...w.conversation, ...conversation }, minimized: false }
            : w,
        )
        : [...prev, { conversation, minimized: false }]
      return enforceMaxExpanded(next, conversation.id)
    })
  }, [])

  const closeChatWindow = useCallback((conversationId) => {
    setOpenWindows((prev) => prev.filter((w) => w.conversation.id !== conversationId))
  }, [])

  const toggleMinimizeChatWindow = useCallback((conversationId) => {
    setOpenWindows((prev) => {
      const target = prev.find((w) => w.conversation.id === conversationId)
      if (!target) return prev
      const nextMinimized = !target.minimized
      const next = prev.map((w) =>
        w.conversation.id === conversationId
          ? {
            ...w,
            minimized: nextMinimized,
            conversation: nextMinimized ? w.conversation : { ...w.conversation, unreadCount: 0 },
          }
          : w,
      )
      return nextMinimized ? next : enforceMaxExpanded(next, conversationId)
    })
  }, [])

  const updateWindowConversation = useCallback((updatedConv) => {
    if (!updatedConv?.id) return
    setOpenWindows((prev) =>
      prev.map((w) =>
        w.conversation.id === updatedConv.id
          ? { ...w, conversation: { ...w.conversation, ...updatedConv } }
          : w,
      ),
    )
  }, [])

  const openComposeWindow = useCallback(() => setComposeOpen(true), [])
  const closeComposeWindow = useCallback(() => setComposeOpen(false), [])

  useEffect(() => {
    if (!authenticated) {
      setSummary({ unreadInboxCount: 0, pendingRequestCount: 0 })
      setOpenWindows([])
      setComposeOpen(false)
      return undefined
    }

    let stopped = false
    let socket = null
    refreshSummary()

    const connect = () => {
      if (stopped) return
      socket = createChatSocket()
      if (!socket) return
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data)
          listenersRef.current.forEach((listener) => listener(payload))
          if (payload?.conversationId) {
            setOpenWindows((prev) =>
              prev.map((w) => {
                if (w.conversation.id !== payload.conversationId) return w
                if (payload.type === 'MESSAGE_CREATED' && payload.message) {
                  const preview = payload.message.content || '[Đính kèm]'
                  const unreadInc = w.minimized && !payload.message.mine ? 1 : 0
                  return {
                    ...w,
                    conversation: {
                      ...w.conversation,
                      lastMessagePreview: preview,
                      lastMessageAt: payload.message.createdAt,
                      lastMessageSenderId: payload.message.senderId,
                      unreadCount: (w.conversation.unreadCount || 0) + unreadInc,
                    },
                  }
                }
                if (payload.type === 'MESSAGE_READ' && payload.lastReadAt) {
                  return {
                    ...w,
                    conversation: {
                      ...w.conversation,
                      peerLastReadAt: payload.lastReadAt,
                    },
                  }
                }
                if (payload.type === 'REQUEST_ACCEPTED') {
                  return {
                    ...w,
                    conversation: {
                      ...w.conversation,
                      requestStatus: 'ACCEPTED',
                      canSend: true,
                      cannotSendReason: null,
                    },
                  }
                }
                return w
              }),
            )
          }
          refreshSummary()
        } catch {
          // Ignore malformed frames.
        }
      }
      socket.onclose = () => {
        if (!stopped) {
          reconnectTimer.current = window.setTimeout(connect, 3000)
        }
      }
    }
    connect()

    return () => {
      stopped = true
      window.clearTimeout(reconnectTimer.current)
      socket?.close()
    }
  }, [authenticated, refreshSummary])

  const value = useMemo(() => ({
    unreadInboxCount: summary.unreadInboxCount,
    pendingRequestCount: summary.pendingRequestCount,
    totalUnread: (summary.unreadInboxCount || 0) + (summary.pendingRequestCount || 0),
    hasChatDock: true,
    openWindows,
    composeOpen,
    refreshSummary,
    subscribeChatEvent,
    openChatWindow,
    closeChatWindow,
    toggleMinimizeChatWindow,
    updateWindowConversation,
    openComposeWindow,
    closeComposeWindow,
  }), [
    summary.pendingRequestCount,
    summary.unreadInboxCount,
    openWindows,
    composeOpen,
    refreshSummary,
    subscribeChatEvent,
    openChatWindow,
    closeChatWindow,
    toggleMinimizeChatWindow,
    updateWindowConversation,
    openComposeWindow,
    closeComposeWindow,
  ])

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}

export const useChat = () => useContext(ChatContext)
