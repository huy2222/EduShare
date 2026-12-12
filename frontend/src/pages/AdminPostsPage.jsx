import { useEffect, useRef, useState } from 'react'
import { AdminIcon, Pagination } from '../components/AdminUi'
import AdminVisibilityAction from '../components/AdminVisibilityAction'
import Toast, { useToast } from '../components/Toast'
import { getModerationPosts, getModerationPostStats } from '../services/adminApi'
import '../styles/admin-post-detail.css'

export const postStatus = (post) => {
  if (post.status === 'HIDDEN') return { key: 'hidden', label: 'Đã ẩn' }
  if (post.versionStatus === 'REJECTED') return { key: 'rejected', label: 'Từ chối' }
  if (post.versionStatus === 'PENDING') return { key: 'pending', label: 'Chờ duyệt' }
  if (post.status === 'PUBLISHED') return { key: 'published', label: 'Đã duyệt' }
  return { key: 'unpublished', label: 'Chưa công khai' }
}

const dateTime = (value) => value ? new Date(value).toLocaleString('vi-VN') : '—'
const number = (value) => value == null ? '—' : Number(value).toLocaleString('vi-VN')
const firstDayOfMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
}

export default function AdminPostsPage({ initialFilters = {}, restoreScrollY = 0, onOpenDetail,
  onOpenReview, onStatusChange, permissions = {} }) {
  const [items, setItems] = useState([])
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState('')
  const [query, setQuery] = useState(initialFilters.query || '')
  const [statusFilter, setStatusFilter] = useState(initialFilters.statusFilter || '')
  const [periodFilter, setPeriodFilter] = useState(initialFilters.periodFilter || '')
  const [page, setPage] = useState(initialFilters.page || 0)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [statsReload, setStatsReload] = useState(0)
  const loaded = useRef(false)
  const { toast, notify, dismiss } = useToast()
  const canReview = permissions.canApprove || permissions.canReject
  const listState = () => ({ filters: { query, statusFilter, periodFilter, page }, scrollY: window.scrollY })

  useEffect(() => {
    if (!restoreScrollY || loading) return
    window.scrollTo?.(0, restoreScrollY)
  }, [restoreScrollY, loading])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    if (loaded.current) setRefreshing(true)
    const timer = window.setTimeout(() => {
      getModerationPosts({ page, size: 10, search: query.trim(), status: statusFilter,
        createdFrom: periodFilter === 'month' ? firstDayOfMonth() : '' },
      { signal: controller.signal })
        .then((response) => {
          if (!active) return
          setItems(response.result?.items || [])
          setTotal(response.result?.totalElements || 0)
          setError('')
          loaded.current = true
        })
        .catch((failure) => { if (active) setError(failure.message || 'Không thể tải danh sách bài viết.') })
        .finally(() => { if (active) { setLoading(false); setRefreshing(false) } })
    }, query ? 250 : 0)
    return () => { active = false; window.clearTimeout(timer); controller.abort() }
  }, [page, query, statusFilter, periodFilter, reload])

  useEffect(() => {
    let active = true
    getModerationPostStats()
      .then((response) => { if (active) { setStats(response.result); setStatsError('') } })
      .catch((failure) => { if (active) setStatsError(failure.message || 'Không thể tải thống kê.') })
    return () => { active = false }
  }, [statsReload, reload])

  const changeStatus = (value) => { setStatusFilter(value); setPage(0); onStatusChange?.(value) }

  return <div className="admin-moderation admin-post-management">
    <Toast toast={toast} onDismiss={dismiss} />
    <div className="admin-stats">
      {[["Tổng bài viết", stats?.total, 'posts'], ['Đã duyệt', stats?.approved, 'documents'],
        ['Chờ duyệt', stats?.pending, 'moderation'], ['Từ chối', stats?.rejected, 'overview']]
        .map(([label, value, icon]) => <article className="admin-stat" key={label}><div><p>{label}</p><strong className="tabular-nums">{number(value)}</strong></div><span className="admin-stat-icon moderation" aria-hidden="true"><AdminIcon name={icon} /></span></article>)}
    </div>
    {statsError && <p className="admin-error" role="alert">{statsError} <button type="button" onClick={() => setStatsReload((value) => value + 1)}>Thử lại</button></p>}
    <div className="admin-toolbar">
      <label className="admin-search"><AdminIcon name="search" /><input aria-label="Tìm kiếm bài viết, người đăng" placeholder="Tìm nội dung hoặc người đăng…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} /></label>
      <select aria-label="Lọc thời gian" value={periodFilter} onChange={(event) => { setPeriodFilter(event.target.value); setPage(0) }}><option value="">Mọi thời gian</option><option value="month">Tháng này</option></select>
      <button type="button" onClick={() => { setQuery(''); setPeriodFilter(''); changeStatus('') }}>Đặt lại</button>
    </div>
    <div className="admin-document-status-tabs" role="tablist" aria-label="Trạng thái bài viết">
      {[["", 'Tất cả', stats?.total], ['PENDING', 'Chờ duyệt', stats?.pending],
        ['PUBLISHED', 'Đã duyệt', stats?.approved], ['REJECTED', 'Từ chối', stats?.rejected],
        ['HIDDEN', 'Đã ẩn', stats?.hidden]].map(([value, label, count]) =>
          <button key={value} type="button" role="tab" aria-label={label} aria-selected={statusFilter === value}
            className={statusFilter === value ? 'is-active' : ''} onClick={() => changeStatus(value)}>{label}{count != null && <span>{number(count)}</span>}</button>)}
    </div>
    {error && <p role="alert" className="admin-error">{error} <button type="button" onClick={() => setReload((value) => value + 1)}>Thử lại</button></p>}
    <section className="admin-table-panel">
      <div className="admin-table-title"><h2>Danh sách bài viết</h2><span>{loading ? 'Đang tải…' : refreshing ? 'Đang cập nhật…' : `${number(total)} bài viết`}</span></div>
      <div className="admin-table-scroll" aria-busy={refreshing}>
        <table className="admin-moderation-table admin-post-table"><thead><tr><th>BÀI VIẾT</th><th>NGƯỜI ĐĂNG</th><th>ĐÍNH KÈM</th><th>TRẠNG THÁI</th><th>NGÀY TẠO</th><th>THAO TÁC</th></tr></thead>
          <tbody>{loading ? Array.from({ length: 5 }, (_, row) => <tr key={row} className="admin-document-skeleton-row">{Array.from({ length: 6 }, (_, cell) => <td key={cell}><span className="admin-document-skeleton" /></td>)}</tr>) : items.length ? items.map((item) => {
            const status = postStatus(item)
            return <tr key={item.id}><td><div className="moderation-document"><b>{item.content?.trim() || 'Bài viết có tệp đính kèm'}</b></div></td><td><div className="moderation-uploader"><b>{item.authorName || 'Người dùng'}</b><small>{item.authorEmail}</small></div></td><td>{item.imageCount || 0} ảnh · {item.documentCount || 0} tài liệu</td><td><span className={`moderation-pill status-${status.key}`}>{status.label}</span></td><td className="admin-post-table__date">{dateTime(item.createdAt)}</td><td className="admin-post-table__actions"><div className="admin-row-actions"><button type="button" className="moderation-action is-detail" onClick={() => onOpenDetail?.(item.id, listState())}>Chi tiết</button>{item.versionStatus === 'PENDING' && canReview && <button type="button" className="moderation-action is-review" onClick={() => onOpenReview?.(item.id, listState())}>Kiểm duyệt</button>}{permissions.canHide && (item.status === 'PUBLISHED' || (item.status === 'HIDDEN' && item.everPublished)) && <AdminVisibilityAction kind="post" item={{ ...item, title: item.content?.trim().slice(0, 160) }} hidden={item.status === 'HIDDEN'} disabled={refreshing} onSuccess={(message) => { notify(message); setReload((value) => value + 1) }} />}</div></td></tr>
          }) : <tr><td colSpan={6} className="admin-empty">Không tìm thấy bài viết phù hợp.</td></tr>}</tbody>
        </table>
      </div>
      <Pagination page={page} total={total} size={10} onChange={setPage} />
    </section>
  </div>
}
