import { useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { useNotifications } from './NotificationProvider'
import { isAdminNotification } from '../services/notificationScope'

export default function AdminNotificationLink() {
  const { notifications, loadNotifications } = useNotifications()
  useEffect(() => { loadNotifications() }, [loadNotifications])
  const count = notifications.filter((item) => isAdminNotification(item) && !item.read).length
  return <NavLink to="/admin/notifications" className="admin-notification-link">
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
    <span>Thông báo quản trị</span>
    {count > 0 && <span className="admin-notification-count" aria-label={`${count} chưa đọc`}>{count > 99 ? '99+' : count}</span>}
  </NavLink>
}
