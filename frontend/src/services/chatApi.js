import { apiDelete, apiGet, apiPostForm, apiPostJson, apiPutJson } from './apiClient'

export function getChatSummary() {
  return apiGet('/messages/summary')
}

export function getConversations({ box = 'inbox', query = '', page = 0, size = 20 } = {}) {
  const params = new URLSearchParams({ box, page: String(page), size: String(size) })
  if (query && query.trim()) {
    params.set('query', query.trim())
  }
  return apiGet(`/messages/conversations?${params.toString()}`)
}

export function openConversation(targetUserId) {
  return apiPostJson('/messages/conversations', { targetUserId })
}

export function getConversationMessages(conversationId, { page = 0, size = 30 } = {}) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/messages/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`)
}

export function sendChatMessage(conversationId, { content = '', sharedDocumentId = null, sharedQuizId = null } = {}) {
  return apiPostJson(`/messages/conversations/${encodeURIComponent(conversationId)}/messages`, {
    content: content || null,
    sharedDocumentId: sharedDocumentId || null,
    sharedQuizId: sharedQuizId || null,
  })
}

export function sendChatImage(conversationId, file, caption = '') {
  const formData = new FormData()
  formData.append('file', file)
  if (caption && caption.trim()) {
    formData.append('caption', caption.trim())
  }
  return apiPostForm(`/messages/conversations/${encodeURIComponent(conversationId)}/images`, formData)
}

export function markConversationRead(conversationId) {
  return apiPutJson(`/messages/conversations/${encodeURIComponent(conversationId)}/read`, {})
}

export function acceptMessageRequest(conversationId) {
  return apiPostJson(`/messages/conversations/${encodeURIComponent(conversationId)}/accept`, {})
}

export function deleteConversation(conversationId) {
  return apiDelete(`/messages/conversations/${encodeURIComponent(conversationId)}`)
}

export function recallChatMessage(messageId, scope = 'EVERYONE') {
  return apiDelete(`/messages/${encodeURIComponent(messageId)}?scope=${encodeURIComponent(scope)}`)
}

export function getChatAttachmentUrl(attachmentPath) {
  if (!attachmentPath) return ''
  if (attachmentPath.startsWith('/api/v1/')) {
    return `/api/${attachmentPath.slice('/api/v1/'.length)}`
  }
  return attachmentPath
}

export function createChatSocket() {
  if (typeof WebSocket === 'undefined') return null
  const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
  const url = new URL(`${apiBase}/ws/messages`, window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return new WebSocket(url)
}

const DOC_URL_REGEX = /\/documents\/([0-9a-fA-F-]{36})(?:[/?#\s]|$)/
const QUIZ_URL_REGEX = /\/quizzes\/([0-9a-fA-F-]{36})(?:[/?#\s]|$)/

export function detectEduShareLink(text) {
  if (!text || typeof text !== 'string') return null
  const docMatch = text.match(DOC_URL_REGEX)
  if (docMatch) return { type: 'DOCUMENT', id: docMatch[1] }
  const quizMatch = text.match(QUIZ_URL_REGEX)
  if (quizMatch) return { type: 'QUIZ', id: quizMatch[1] }
  return null
}
