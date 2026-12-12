import { Link, useLocation } from 'react-router-dom'
import '../styles/admin-breadcrumbs.css'

export default function AdminBreadcrumbs({ kind, review = false, disabled = false, onListClick }) {
  const location = useLocation()
  const listState = location.state?.listState || {}
  const section = kind === 'post' ? 'posts' : 'documents'
  const base = `/admin/${section}`
  const listUrl = listState.filters?.statusFilter
    ? `${base}?status=${encodeURIComponent(listState.filters.statusFilter)}` : base
  const items = [
    { label: kind === 'post' ? 'Quản lý bài viết' : 'Quản lý tài liệu', to: listUrl, state: listState, onClick: onListClick },
    { label: `${review ? 'Kiểm duyệt' : 'Chi tiết'} ${kind === 'post' ? 'bài viết' : 'tài liệu'}` },
  ]
  return <nav className="admin-breadcrumbs" aria-label="Đường dẫn điều hướng">
    <ol>{items.map((item, index) => <li key={index}>
      {index > 0 && <span className="admin-breadcrumbs__separator" aria-hidden="true">›</span>}
      {item.to ? <Link to={item.to} state={item.state} title={item.label}
        aria-disabled={disabled || undefined} tabIndex={disabled ? -1 : undefined}
        onClick={(event) => {
          if (disabled) event.preventDefault()
          else if (item.onClick) { event.preventDefault(); item.onClick() }
        }}>{item.label}</Link> : <span aria-current="page" title={item.label}>{item.label}</span>}
    </li>)}</ol>
  </nav>
}
