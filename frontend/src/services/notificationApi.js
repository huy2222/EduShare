import { apiGet, apiPutJson } from './apiClient'

export const getNotifications = () => apiGet('/notifications')
export const getUnreadNotificationCount = () => apiGet('/notifications/unread-count')
export const markNotificationRead = (id) => apiPutJson(`/notifications/${id}/read`)
export const markAllNotificationsRead = () => apiPutJson('/notifications/read-all')

export function createNotificationSocket() {
  const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
  const url = new URL(`${apiBase}/ws/notifications`, window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return new WebSocket(url)
}

export function resolveNotificationLink(notification) {
  if (!notification) return null
  if (notification.type === 'FRIEND_REQUEST_RECEIVED') {
    return { to: '/friends?tab=incoming', label: 'Xem lời mời kết bạn' }
  }
  if (notification.type === 'FRIEND_REQUEST_ACCEPTED') {
    return notification.actorId
      ? { to: `/users/${notification.actorId}`, label: 'Xem trang cá nhân' }
      : { to: '/friends', label: 'Xem bạn bè' }
  }
  if (notification.targetType === 'POST' && notification.targetId) {
    return { to: `/posts/${notification.targetId}`, label: 'Xem bài viết' }
  }
  if (notification.targetType === 'QUIZ' && notification.targetId) {
    return { to: `/quizzes/${notification.targetId}`, label: 'Mở bộ quiz' }
  }
  if (notification.targetType === 'DOCUMENT' && notification.targetId) {
    return { to: `/documents/${notification.targetId}`, label: 'Mở tài liệu' }
  }
  if (notification.postId) {
    return { to: `/posts/${notification.postId}`, label: 'Xem bài viết' }
  }
  if (notification.documentId) {
    return { to: `/documents/${notification.documentId}`, label: 'Mở tài liệu' }
  }
  return null
}
