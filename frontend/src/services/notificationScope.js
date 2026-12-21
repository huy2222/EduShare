export const ADMIN_NOTIFICATION_TYPES = [
  'DOCUMENT_PENDING_REVIEW',
  'POST_PENDING_REVIEW',
  'REPORT_CREATED',
]

export const isAdminNotification = (notification) =>
  ADMIN_NOTIFICATION_TYPES.includes(notification?.type)
