import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BrowsePagination } from '../components/BrowseControls'
import LibraryIcon from '../components/LibraryIcon'
import LibraryLayout from '../components/LibraryLayout'
import Toast, { useToast } from '../components/Toast'
import { deleteQuiz, getMyQuizAttempts, getMyQuizzes } from '../services/quizApi'
import {
  difficultyLabels,
  formatQuizDate,
  formatQuizDuration,
  formatQuizNumber,
  formatScoreOutOfTen,
  modeLabels,
  statusLabels,
  visibilityLabels,
} from '../services/quizDisplay'
import '../styles/quiz.css'

export default function MyQuizzesPage(props) {
  const [tab, setTab] = useState('created')
  const [statusFilter, setStatusFilter] = useState('')
  const [quizPage, setQuizPage] = useState(0)
  const [attemptPage, setAttemptPage] = useState(0)
  const [quizData, setQuizData] = useState(null)
  const [attemptData, setAttemptData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deletingId, setDeletingId] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const { toast, notify, dismiss } = useToast()

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const request = tab === 'created'
      ? getMyQuizzes({ status: statusFilter, page: quizPage, size: 12 })
      : getMyQuizAttempts({ page: attemptPage, size: 12 })
    request
      .then((response) => {
        if (!active) return
        if (tab === 'created') {
          setQuizData(response.result)
        } else {
          setAttemptData(response.result)
        }
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Không thể tải dữ liệu.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [tab, statusFilter, quizPage, attemptPage, reloadTick])

  async function handleDelete(quiz) {
    if (!window.confirm(`Bạn có chắc muốn xóa bộ quiz "${quiz.title}"?`)) return
    setDeletingId(quiz.id)
    try {
      await deleteQuiz(quiz.id)
      notify('Đã xóa bộ quiz.')
      setReloadTick((t) => t + 1)
    } catch (err) {
      notify(err?.message || 'Không thể xóa bộ quiz.', true)
    } finally {
      setDeletingId('')
    }
  }

  return (
    <LibraryLayout
      {...props}
      activePage="quizzes"
      breadcrumbs={[{ label: 'Trắc nghiệm', to: '/quizzes' }, { label: 'Quiz của tôi' }]}
    >
      <div className="quiz-heading">
        <div>
          <h1>Quiz của tôi</h1>
          <p>Quản lý các bộ câu hỏi bạn đã tạo và theo dõi lịch sử làm bài ôn tập.</p>
        </div>
        <div className="quiz-heading__actions">
          <Link className="library-button" to="/quizzes">
            Khám phá kho Quiz
          </Link>
          <Link className="library-button library-button--primary" to="/quizzes/new">
            <LibraryIcon name="plus" size={16} />
            <span>Tạo bộ Quiz</span>
          </Link>
        </div>
      </div>

      <div className="quiz-tabs" role="tablist" aria-label="Danh mục Quiz của tôi">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'created'}
          className={`library-button${tab === 'created' ? ' library-button--selected' : ''}`}
          onClick={() => setTab('created')}
        >
          Bộ Quiz đã tạo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'attempts'}
          className={`library-button${tab === 'attempts' ? ' library-button--selected' : ''}`}
          onClick={() => setTab('attempts')}
        >
          Lịch sử làm bài
        </button>
      </div>

      {tab === 'created' && (
        <div className="quiz-tabs" role="group" aria-label="Lọc trạng thái bộ quiz">
          {[
            ['', 'Tất cả'],
            ['PUBLISHED', 'Đã xuất bản'],
            ['DRAFT', 'Bản nháp'],
            ['HIDDEN', 'Đã bị ẩn'],
          ].map(([value, label]) => (
            <button
              key={value || 'all'}
              type="button"
              className={`library-button${statusFilter === value ? ' library-button--selected' : ''}`}
              onClick={() => {
                setStatusFilter(value)
                setQuizPage(0)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="quiz-alert quiz-alert--error" role="alert">
          {error}{' '}
          <button type="button" className="library-button" onClick={() => setReloadTick((t) => t + 1)}>
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <p className="quiz-related-status">Đang tải dữ liệu…</p>
      ) : tab === 'created' ? (
        !quizData || quizData.items.length === 0 ? (
          <div className="quiz-related-empty">
            <p>Bạn chưa tạo bộ quiz nào ở mục này.</p>
            <Link className="library-button library-button--primary" to="/quizzes/new">
              Tạo bộ Quiz đầu tiên
            </Link>
          </div>
        ) : (
          <>
            <div className="quiz-table-wrap">
              <table className="quiz-table">
                <thead>
                  <tr>
                    <th>Bộ quiz</th>
                    <th>Môn học</th>
                    <th>Trạng thái</th>
                    <th>Số câu</th>
                    <th>Lượt làm</th>
                    <th>Cập nhật</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {quizData.items.map((quiz) => (
                    <tr key={quiz.id}>
                      <td>
                        <Link className="quiz-card__title" to={`/quizzes/${quiz.id}`}>
                          <strong>{quiz.title}</strong>
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--ed-ink-muted)', marginTop: 2 }}>
                          {difficultyLabels[quiz.difficulty]} · {visibilityLabels[quiz.visibility]}
                        </div>
                        {quiz.status === 'HIDDEN' && quiz.hiddenReason && (
                          <div style={{ fontSize: 12, color: 'var(--ed-danger)', marginTop: 4 }}>
                            Lý do ẩn: {quiz.hiddenReason}
                          </div>
                        )}
                      </td>
                      <td data-label="Môn học">
                        <span><span className="ed-code-tag">{quiz.subjectCode}</span> {quiz.subjectName}</span>
                      </td>
                      <td data-label="Trạng thái">
                        <span className={`quiz-badge quiz-badge--${quiz.status === 'HIDDEN' ? 'danger' : (quiz.status || 'DRAFT').toLowerCase()}`}>
                          {statusLabels[quiz.status] || quiz.status}
                        </span>
                      </td>
                      <td data-label="Số câu" className="tabular-nums">{formatQuizNumber(quiz.questionCount)}</td>
                      <td data-label="Lượt làm" className="tabular-nums">{formatQuizNumber(quiz.attemptCount)}</td>
                      <td data-label="Cập nhật">{formatQuizDate(quiz.updatedAt)}</td>
                      <td>
                        <div className="quiz-table-actions">
                          {quiz.status !== 'HIDDEN' && (
                            <Link className="quiz-icon-btn" to={`/quizzes/${quiz.id}/edit`}>
                              <LibraryIcon name="edit" size={14} />
                              <span>Sửa</span>
                            </Link>
                          )}
                          <button
                            type="button"
                            className="quiz-icon-btn quiz-icon-btn--danger"
                            disabled={deletingId === quiz.id}
                            onClick={() => handleDelete(quiz)}
                          >
                            <LibraryIcon name="trash" size={14} />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <BrowsePagination
              page={quizPage}
              size={12}
              total={quizData.totalElements}
              noun="bộ quiz"
              onChange={setQuizPage}
            />
          </>
        )
      ) : !attemptData || attemptData.items.length === 0 ? (
        <div className="quiz-related-empty">
          <p>Bạn chưa thực hiện lượt làm bài nào.</p>
          <Link className="library-button library-button--primary" to="/quizzes">
            Tìm bộ Quiz để luyện tập
          </Link>
        </div>
      ) : (
        <>
          <div className="quiz-table-wrap">
            <table className="quiz-table">
              <thead>
                <tr>
                  <th>Bộ quiz</th>
                  <th>Chế độ</th>
                  <th>Trạng thái</th>
                  <th>Kết quả</th>
                  <th>Thời gian làm</th>
                  <th>Ngày làm</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {attemptData.items.map((attempt) => (
                  <tr key={attempt.id}>
                    <td>
                      <Link className="quiz-card__title" to={`/quizzes/${attempt.quizId}`}>
                        <strong>{attempt.quizTitle}</strong>
                      </Link>
                      <div style={{ fontSize: 12, color: 'var(--ed-ink-muted)', marginTop: 2 }}>
                        {attempt.subjectCode} · {attempt.subjectName}
                      </div>
                    </td>
                    <td data-label="Chế độ">{modeLabels[attempt.mode] || attempt.mode}</td>
                    <td data-label="Trạng thái">
                      <span className={`quiz-badge ${attempt.status === 'SUBMITTED' ? 'quiz-badge--success' : 'quiz-badge--warning'}`}>
                        {attempt.status === 'SUBMITTED' ? 'Đã nộp' : 'Đang làm dở'}
                      </span>
                    </td>
                    <td data-label="Kết quả" className="tabular-nums">
                      {attempt.status === 'SUBMITTED'
                        ? `${formatScoreOutOfTen(attempt.score, attempt.maxScore, attempt.scoreOutOfTen)} điểm (${attempt.correctCount}/${attempt.totalQuestions} câu đúng)`
                        : `${attempt.totalQuestions} câu`}
                    </td>
                    <td data-label="Thời gian làm">{attempt.durationSeconds != null ? formatQuizDuration(attempt.durationSeconds) : '—'}</td>
                    <td data-label="Ngày làm">{formatQuizDate(attempt.startedAt)}</td>
                    <td>
                      {attempt.status === 'SUBMITTED' ? (
                        <Link className="quiz-icon-btn" to={`/quizzes/attempts/${attempt.id}`}>
                          Xem kết quả
                        </Link>
                      ) : (
                        <Link
                          className="quiz-icon-btn"
                          to={`/quizzes/${attempt.quizId}/play?attemptId=${encodeURIComponent(attempt.id)}`}
                        >
                          Tiếp tục làm
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <BrowsePagination
            page={attemptPage}
            size={12}
            total={attemptData.totalElements}
            noun="lượt làm bài"
            onChange={setAttemptPage}
          />
        </>
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </LibraryLayout>
  )
}
