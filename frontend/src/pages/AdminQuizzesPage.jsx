import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminIcon, Modal, Pagination, formatAdminNumber } from '../components/AdminUi'
import Toast, { useToast } from '../components/Toast'
import {
  getAdminQuizStats,
  getAdminQuizzes,
  setAdminQuizVisibility,
} from '../services/adminApi'

const QUIZ_STATUS_META = {
  PUBLISHED: { key: 'approved', label: 'Đang công khai' },
  HIDDEN: { key: 'hidden', label: 'Đã ẩn' },
  DRAFT: { key: 'unpublished', label: 'Bản nháp' },
}

const QUIZ_DIFFICULTY_LABELS = {
  BASIC: 'Cơ bản',
  INTERMEDIATE: 'Trung bình',
  ADVANCED: 'Nâng cao',
}

const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString('vi-VN') : '—'

const formatStat = (value) =>
  value == null ? '—' : formatAdminNumber(value)

export default function AdminQuizzesPage({ canHide = true }) {
  const [items, setItems] = useState([])
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [visibilityModal, setVisibilityModal] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [modalError, setModalError] = useState('')
  const loaded = useRef(false)
  const { toast, notify, dismiss } = useToast()

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    if (loaded.current) setRefreshing(true)
    const timer = window.setTimeout(() => {
      getAdminQuizzes(
        { page, size: 10, search: query.trim(), status: statusFilter },
        { signal: controller.signal },
      )
        .then((response) => {
          if (!active) return
          setItems(response.result?.items || [])
          setTotal(response.result?.totalElements || 0)
          setError('')
          loaded.current = true
        })
        .catch((failure) => {
          if (active && failure.name !== 'AbortError') {
            setError(failure.message || 'Không thể tải danh sách bộ trắc nghiệm.')
          }
        })
        .finally(() => {
          if (active) {
            setLoading(false)
            setRefreshing(false)
          }
        })
    }, query ? 250 : 0)
    return () => {
      active = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [page, query, statusFilter, reload])

  useEffect(() => {
    let active = true
    getAdminQuizStats()
      .then((response) => {
        if (active) {
          setStats(response.result || null)
          setStatsError('')
        }
      })
      .catch((failure) => {
        if (active) setStatsError(failure.message || 'Không thể tải thống kê.')
      })
    return () => {
      active = false
    }
  }, [reload])

  const openVisibilityModal = (quiz, hidden) => {
    setVisibilityModal({ quiz, hidden })
    setReason('')
    setModalError('')
  }

  const submitVisibility = async (event) => {
    event.preventDefault()
    if (!visibilityModal) return
    const trimmed = reason.trim()
    if (!trimmed) {
      setModalError('Vui lòng nhập lý do thao tác.')
      return
    }
    setBusy(true)
    setModalError('')
    try {
      await setAdminQuizVisibility(visibilityModal.quiz.id, visibilityModal.hidden, trimmed)
      notify(
        visibilityModal.hidden
          ? 'Đã ẩn bộ trắc nghiệm và gửi thông báo tới tác giả.'
          : 'Đã khôi phục hiển thị bộ trắc nghiệm và gửi thông báo tới tác giả.',
      )
      setVisibilityModal(null)
      setReason('')
      setReload((value) => value + 1)
    } catch (failure) {
      setModalError(failure.message || 'Không thể cập nhật trạng thái bộ trắc nghiệm.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin-moderation admin-quiz-management">
      <Toast toast={toast} onDismiss={dismiss} />

      <div className="admin-stats">
        {[
          ['Tổng bộ trắc nghiệm', stats?.total, 'quizzes'],
          ['Đang công khai', stats?.published, 'documents'],
          ['Đã ẩn', stats?.hidden, 'reports'],
          ['Bản nháp', stats?.draft, 'overview'],
        ].map(([label, value, icon]) => (
          <article className="admin-stat" key={label}>
            <div>
              <p>{label}</p>
              <strong className="tabular-nums">{formatStat(value)}</strong>
            </div>
            <span className={`admin-stat-icon ${icon}`} aria-hidden="true">
              <AdminIcon name={icon} />
            </span>
          </article>
        ))}
      </div>

      {statsError && (
        <p className="admin-error" role="alert">
          {statsError}{' '}
          <button type="button" onClick={() => setReload((v) => v + 1)}>
            Thử lại
          </button>
        </p>
      )}

      <div className="admin-toolbar">
        <label className="admin-search">
          <AdminIcon name="search" />
          <input
            aria-label="Tìm bộ trắc nghiệm, môn học hoặc người tạo"
            placeholder="Tìm theo tên bộ quiz, môn học hoặc người tạo…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(0)
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            setQuery('')
            setStatusFilter('')
            setPage(0)
          }}
        >
          Đặt lại
        </button>
      </div>

      <div className="admin-document-status-tabs" role="tablist" aria-label="Trạng thái bộ trắc nghiệm">
        {[
          ['', 'Tất cả', stats?.total],
          ['PUBLISHED', 'Đang công khai', stats?.published],
          ['HIDDEN', 'Đã ẩn', stats?.hidden],
          ['DRAFT', 'Bản nháp', stats?.draft],
        ].map(([value, label, count]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-label={label}
            aria-selected={statusFilter === value}
            className={statusFilter === value ? 'is-active' : ''}
            onClick={() => {
              setStatusFilter(value)
              setPage(0)
            }}
          >
            {label}
            {count != null && <span>{formatStat(count)}</span>}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="admin-error">
          {error}{' '}
          <button type="button" onClick={() => setReload((v) => v + 1)}>
            Thử lại
          </button>
        </p>
      )}

      <section className="admin-table-panel">
        <div className="admin-table-title">
          <h2>Danh sách bộ trắc nghiệm</h2>
          <span>
            {loading
              ? 'Đang tải…'
              : refreshing
                ? 'Đang cập nhật…'
                : `${formatAdminNumber(total)} bộ trắc nghiệm`}
          </span>
        </div>

        <div className="admin-table-scroll" aria-busy={refreshing}>
          <table className="admin-moderation-table is-management">
            <thead>
              <tr>
                <th>BỘ TRẮC NGHIỆM</th>
                <th>MÔN HỌC</th>
                <th>NGƯỜI TẠO</th>
                <th>QUY MÔ</th>
                <th>TRẠNG THÁI</th>
                <th>NGÀY TẠO</th>
                <th>THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="admin-empty">
                    Đang tải danh sách bộ trắc nghiệm…
                  </td>
                </tr>
              ) : items.length ? (
                items.map((item) => {
                  const meta = QUIZ_STATUS_META[item.status] || {
                    key: 'unpublished',
                    label: item.status,
                  }
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="moderation-document">
                          <b>{item.title}</b>
                          {item.hiddenReason && item.status === 'HIDDEN' && (
                            <small>Lý do ẩn: {item.hiddenReason}</small>
                          )}
                        </div>
                      </td>
                      <td className="moderation-academic-cell">
                        <b>{item.subjectName || '—'}</b>
                        <small>
                          {QUIZ_DIFFICULTY_LABELS[item.difficulty] || item.difficulty || '—'}
                        </small>
                      </td>
                      <td>
                        <div className="moderation-uploader">
                          <b>
                            {item.creatorId ? (
                              <Link to={`/users/${item.creatorId}`} target="_blank" rel="noreferrer">
                                {item.creatorName || 'Người dùng'}
                              </Link>
                            ) : (
                              item.creatorName || 'Người dùng'
                            )}
                          </b>
                          <small>{item.creatorEmail || '—'}</small>
                        </div>
                      </td>
                      <td className="tabular-nums">
                        {item.questionCount || 0} câu · {formatAdminNumber(item.attemptCount || 0)} lượt
                      </td>
                      <td>
                        <span className={`moderation-pill status-${meta.key}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="tabular-nums">{formatDateTime(item.createdAt)}</td>
                      <td>
                        <div className="admin-row-actions">
                          {item.status === 'PUBLISHED' && (
                            <a
                              className="moderation-action is-detail"
                              href={`/quizzes/${item.id}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Xem quiz
                            </a>
                          )}
                          {canHide && item.status === 'PUBLISHED' && (
                            <button
                              type="button"
                              className="moderation-action is-hide"
                              disabled={refreshing}
                              onClick={() => openVisibilityModal(item, true)}
                            >
                              Ẩn
                            </button>
                          )}
                          {canHide && item.status === 'HIDDEN' && (
                            <button
                              type="button"
                              className="moderation-action is-restore"
                              disabled={refreshing}
                              onClick={() => openVisibilityModal(item, false)}
                            >
                              Khôi phục
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={7} className="admin-empty">
                    Không tìm thấy bộ trắc nghiệm phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination page={page} total={total} size={10} onChange={setPage} />
      </section>

      {visibilityModal && (
        <Modal
          title={
            visibilityModal.hidden
              ? 'Ẩn bộ trắc nghiệm'
              : 'Khôi phục hiển thị bộ trắc nghiệm'
          }
          busy={busy}
          onClose={() => setVisibilityModal(null)}
        >
          <form className="moderation-reject-form" onSubmit={submitVisibility}>
            <p>
              {visibilityModal.hidden
                ? `Bộ trắc nghiệm “${visibilityModal.quiz.title}” sẽ bị ẩn khỏi danh sách công khai và người tạo sẽ nhận được thông báo.`
                : `Bộ trắc nghiệm “${visibilityModal.quiz.title}” sẽ được hiển thị lại công khai và người tạo sẽ nhận được thông báo.`}
            </p>
            <label htmlFor="admin-quiz-visibility-reason">
              {visibilityModal.hidden ? 'Lý do ẩn' : 'Lý do khôi phục'}{' '}
              <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="admin-quiz-visibility-reason"
              rows={3}
              maxLength={1000}
              required
              placeholder={
                visibilityModal.hidden
                  ? 'Nhập lý do ẩn bộ trắc nghiệm…'
                  : 'Nhập ghi chú khôi phục…'
              }
              value={reason}
              onChange={(event) => {
                setReason(event.target.value)
                if (modalError) setModalError('')
              }}
            />
            {modalError && (
              <p role="alert" className="admin-error">
                {modalError}
              </p>
            )}
            <div className="admin-modal-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => setVisibilityModal(null)}
              >
                Hủy
              </button>
              <button
                type="submit"
                className={visibilityModal.hidden ? 'admin-danger' : 'admin-primary'}
                disabled={busy || !reason.trim()}
              >
                {busy
                  ? 'Đang xử lý…'
                  : visibilityModal.hidden
                    ? 'Xác nhận ẩn'
                    : 'Xác nhận khôi phục'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
