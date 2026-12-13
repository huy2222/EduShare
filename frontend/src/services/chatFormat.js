const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

export function getInitials(name) {
  const parts = String(name || 'SV').trim().split(/\s+/)
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('') || 'SV'
}

export function formatRelativeChatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const diffMs = Math.max(0, Date.now() - date.getTime())
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Vừa xong'
  if (mins < 60) return `${mins} phút`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} giờ`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} ngày`
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

export function formatMessageDividerTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const timeStr = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  const now = new Date()
  if (date.toDateString() === now.toDateString()) {
    return timeStr
  }
  const diffDays = (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
  if (diffDays >= 0 && diffDays < 7) {
    return `${timeStr} ${DAY_LABELS[date.getDay()]}`
  }
  const dateStr = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  return `${timeStr} ${dateStr}`
}

export function shouldShowTimeDivider(prevMsg, currMsg) {
  if (!currMsg?.createdAt) return false
  if (!prevMsg?.createdAt) return true
  const prevTime = new Date(prevMsg.createdAt).getTime()
  const currTime = new Date(currMsg.createdAt).getTime()
  if (Number.isNaN(prevTime) || Number.isNaN(currTime)) return false
  return currTime - prevTime >= 15 * 60 * 1000
}

function canJoinWithNeighbor(a, b) {
  if (!a || !b) return false
  if (a.recalled || b.recalled) return false
  if (Boolean(a.mine) !== Boolean(b.mine)) return false
  if (a.senderId && b.senderId && a.senderId !== b.senderId) return false
  if (shouldShowTimeDivider(a, b)) return false
  const tA = new Date(a.createdAt).getTime()
  const tB = new Date(b.createdAt).getTime()
  if (Number.isNaN(tA) || Number.isNaN(tB)) return false
  return Math.abs(tB - tA) <= 5 * 60 * 1000
}

export function getBubbleGroupPosition(messages, index) {
  const curr = messages[index]
  if (!curr || curr.recalled) return 'single'
  const prev = index > 0 ? messages[index - 1] : null
  const next = index < messages.length - 1 ? messages[index + 1] : null
  const joinPrev = canJoinWithNeighbor(prev, curr)
  const joinNext = canJoinWithNeighbor(curr, next)
  if (joinPrev && joinNext) return 'middle'
  if (joinPrev) return 'last'
  if (joinNext) return 'first'
  return 'single'
}

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatChatTimeValue(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function dedupeMessages(list) {
  if (!Array.isArray(list)) return []
  const byId = new Map()
  for (const item of list) {
    if (!item?.id) continue
    const key = String(item.id)
    const existing = byId.get(key)
    byId.set(key, existing ? { ...existing, ...item } : item)
  }
  return [...byId.values()]
}

export function mergeMessageUnique(list, incoming) {
  if (!incoming?.id) return dedupeMessages(list)
  return dedupeMessages([...(Array.isArray(list) ? list : []), incoming])
}
