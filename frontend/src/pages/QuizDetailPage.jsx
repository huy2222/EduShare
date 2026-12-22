import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import LibraryIcon from '../components/LibraryIcon'
import LibraryLayout from '../components/LibraryLayout'
import ReportModal from '../components/ReportModal'
import Toast, { useToast } from '../components/Toast'
import { deleteQuiz, getQuizDetail, startQuizAttempt } from '../services/quizApi'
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

export default function QuizDetailPage(props) {
  const { id } = useParams()
  const navigate = useNavigate()
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mode, setMode] = useState('PRACTICE')
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleOptions, setShuffleOptions] = useState(false)
  const [starting, setStarting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const { toast, notify, dismiss } = useToast()

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getQuizDetail(id)
      .then((response) => {
        if (!active) return
        const result = response.result
        setDetail(result)
        setShuffleQuestions(Boolean(result.shuffleQuestions))
        setShuffleOptions(Boolean(result.shuffleOptions))
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Không thể tải thông tin bộ quiz.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  async function handleStart() {
    setStarting(true)
    try {
      const response = await startQuizAttempt(id, {
        mode,
        shuffleQuestions,
        shuffleOptions,
      })
      const attemptId = response.result?.attemptId
      navigate(`/quizzes/${id}/play?attemptId=${encodeURIComponent(attemptId)}`)
    } catch (err) {
      notify(err?.message || 'Không thể bắt đầu lượt làm bài.', true)
      setStarting(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm('Bạn có chắc chắn muốn xóa bộ quiz này?')) return
    setDeleting(true)
    try {
      await deleteQuiz(id)
      notify('Đã xóa bộ quiz.')
      navigate('/my-quizzes', { replace: true })
    } catch (err) {
      notify(err?.message || 'Không thể xóa bộ quiz.', true)
      setDeleting(false)
    }
  }

  const quiz = detail?.quiz

  return (
    <LibraryLayout
      {...props}
      activePage="quizzes"
      breadcrumbs={[
        { label: 'Trắc nghiệm', to: '/quizzes' },
        { label: quiz?.title || 'Chi tiết bộ Quiz' },
      ]}
    >
      {loading ? (
        <p className="quiz-related-status">Đang tải thông tin bộ quiz…</p>
      ) : error ? (
        <div className="quiz-alert quiz-alert--error" role="alert">{error}</div>
      ) : quiz && (
        <div style={{ display: 'grid', gap: 24 }}>
          {quiz.status === 'HIDDEN' && (
            <div className="quiz-alert quiz-alert--error" role="alert">
              <strong>Bộ quiz này đã bị quản trị viên ẩn do vi phạm.</strong>
              {quiz.hiddenReason && <span> Lý do: {quiz.hiddenReason}</span>}
            </div>
          )}

          <div className="quiz-detail-grid">
            <section className="quiz-detail-hero">
              <div className="quiz-card__top">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <Link className="ed-code-tag" to={`/subjects/${quiz.subjectId}`}>
                    <span className="ed-type-dot" aria-hidden="true" />
                    {quiz.subjectCode}
                  </Link>
                  <span className={`quiz-badge quiz-badge--${(quiz.difficulty || 'INTERMEDIATE').toLowerCase()}`}>
                    {difficultyLabels[quiz.difficulty] || quiz.difficulty}
                  </span>
                  {quiz.status !== 'PUBLISHED' && (
                    <span className={`quiz-badge${quiz.status === 'HIDDEN' ? ' quiz-badge--danger' : ''}`}>
                      {statusLabels[quiz.status] || quiz.status}
                    </span>
                  )}
                  {quiz.visibility === 'PRIVATE' && (
                    <span className="quiz-badge">{visibilityLabels.PRIVATE}</span>
                  )}
                </div>

                {detail.isOwner ? (
                  <div className="quiz-table-actions">
                    {detail.canEdit && (
                      <Link className="library-button" to={`/quizzes/${quiz.id}/edit`}>
                        <LibraryIcon name="edit" size={15} />
                        <span>Chỉnh sửa</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      className="library-button quiz-icon-btn--danger"
                      disabled={deleting}
                      onClick={handleDelete}
                    >
                      <LibraryIcon name="trash" size={15} />
                      <span>{deleting ? 'Đang xóa…' : 'Xóa'}</span>
                    </button>
                  </div>
                ) : quiz.status === 'PUBLISHED' && (
                  <button
                    type="button"
                    className={`library-button ${detail.reported ? 'quiz-report-btn--reported' : ''}`}
                    disabled={Boolean(detail.reported)}
                    onClick={() => setReportOpen(true)}
                  >
                    <LibraryIcon name="flag" size={15} />
                    <span>{detail.reported ? 'Đã báo cáo quiz' : 'Báo cáo quiz'}</span>
                  </button>
                )}
              </div>

              <h1>{quiz.title}</h1>
              <p style={{ margin: 0, color: 'var(--ed-ink-secondary)', fontSize: 15 }}>
                Môn học: <Link to={`/subjects/${quiz.subjectId}`}>{quiz.subjectName}</Link>
                {quiz.facultyName ? ` · ${quiz.facultyName}` : ''}
              </p>
              {quiz.description && (
                <p style={{ margin: 0, color: 'var(--ed-ink-secondary)', lineHeight: 1.55 }}>
                  {quiz.description}
                </p>
              )}

              {quiz.sourceDocumentId && (
                <div className="quiz-related-empty" style={{ justifyContent: 'flex-start' }}>
                  <LibraryIcon name="document" size={16} />
                  <span>
                    Tài liệu ôn tập liên quan:{' '}
                    <Link to={`/documents/${quiz.sourceDocumentId}`}>
                      <strong>{quiz.sourceDocumentTitle || 'Xem tài liệu'}</strong>
                    </Link>
                  </span>
                </div>
              )}

              <div className="quiz-detail-meta tabular-nums">
                <span><LibraryIcon name="layers" size={15} /> <strong>{formatQuizNumber(quiz.questionCount)}</strong> câu hỏi</span>
                <span><LibraryIcon name="clock" size={15} /> {formatQuizDuration(quiz.timeLimitSeconds)}</span>
                <span><LibraryIcon name="users" size={15} /> <strong>{formatQuizNumber(quiz.attemptCount)}</strong> lượt làm bài</span>
              </div>

              <p style={{ margin: 0, fontSize: 13, color: 'var(--ed-ink-muted)' }}>
                Tạo bởi <strong>{quiz.creatorName}</strong> · Cập nhật {formatQuizDate(quiz.updatedAt)}
              </p>
            </section>

            <aside className="quiz-start-card" aria-labelledby="start-quiz-heading">
              <h2 id="start-quiz-heading">Bắt đầu làm bài</h2>

              <div className="quiz-mode-group" role="radiogroup" aria-label="Chọn chế độ làm bài">
                <label className={`quiz-mode-option${mode === 'PRACTICE' ? ' quiz-mode-option--selected' : ''}`}>
                  <div className="quiz-mode-option__head">
                    <input
                      type="radio"
                      name="quiz-mode"
                      value="PRACTICE"
                      checked={mode === 'PRACTICE'}
                      onChange={() => setMode('PRACTICE')}
                    />
                    <span>Chế độ Ôn tập</span>
                  </div>
                  <small>Kiểm tra đáp án và xem giải thích ngay sau từng câu, không giới hạn thời gian.</small>
                </label>

                <label className={`quiz-mode-option${mode === 'EXAM' ? ' quiz-mode-option--selected' : ''}`}>
                  <div className="quiz-mode-option__head">
                    <input
                      type="radio"
                      name="quiz-mode"
                      value="EXAM"
                      checked={mode === 'EXAM'}
                      onChange={() => setMode('EXAM')}
                    />
                    <span>Chế độ Thi thử</span>
                  </div>
                  <small>
                    {quiz.timeLimitSeconds
                      ? `Đếm ngược ${formatQuizDuration(quiz.timeLimitSeconds)}, chấm điểm và mở đáp án sau khi nộp bài.`
                      : 'Nộp bài xong mới chấm điểm và hiển thị đáp án chi tiết.'}
                  </small>
                </label>
              </div>

              <label className="quiz-checkbox-row">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                />
                <span>Trộn thứ tự câu hỏi</span>
              </label>

              <label className="quiz-checkbox-row">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                />
                <span>Trộn thứ tự đáp án</span>
              </label>

              <button
                type="button"
                className="library-button library-button--primary"
                disabled={starting || quiz.questionCount < 1 || quiz.status === 'HIDDEN'}
                onClick={handleStart}
              >
                {quiz.status === 'HIDDEN'
                  ? 'Bộ quiz đã bị ẩn'
                  : starting
                    ? 'Đang khởi tạo bài làm…'
                    : quiz.questionCount < 1
                      ? 'Bộ quiz chưa có câu hỏi'
                      : 'Bắt đầu làm bài'}
              </button>
            </aside>
          </div>

          {detail.recentAttempts?.length > 0 && (
            <section className="quiz-related-section" aria-labelledby="recent-attempts-heading">
              <h2 id="recent-attempts-heading" style={{ margin: '0 0 14px', fontSize: 18 }}>
                Các lần làm gần đây của bạn
              </h2>
              <div className="quiz-table-wrap">
                <table className="quiz-table">
                  <thead>
                    <tr>
                      <th>Chế độ</th>
                      <th>Trạng thái</th>
                      <th>Kết quả</th>
                      <th>Thời gian</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.recentAttempts.map((attempt) => (
                      <tr key={attempt.id}>
                        <td>{modeLabels[attempt.mode] || attempt.mode}</td>
                        <td>{attempt.status === 'SUBMITTED' ? 'Đã nộp' : 'Đang làm dở'}</td>
                        <td className="tabular-nums">
                          {attempt.status === 'SUBMITTED'
                            ? `${formatScoreOutOfTen(attempt.score, attempt.maxScore, attempt.scoreOutOfTen)} điểm (${attempt.correctCount}/${attempt.totalQuestions} câu đúng)`
                            : `${attempt.totalQuestions} câu`}
                        </td>
                        <td>{formatQuizDate(attempt.startedAt)}</td>
                        <td>
                          {attempt.status === 'SUBMITTED' ? (
                            <Link className="quiz-icon-btn" to={`/quizzes/attempts/${attempt.id}`}>
                              Xem kết quả
                            </Link>
                          ) : (
                            <Link
                              className="quiz-icon-btn"
                              to={`/quizzes/${quiz.id}/play?attemptId=${encodeURIComponent(attempt.id)}`}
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
            </section>
          )}
        </div>
      )}

      <ReportModal
        open={reportOpen && Boolean(quiz)}
        targetType="QUIZ"
        targetId={id}
        targetLabel={quiz?.title || ''}
        onClose={() => setReportOpen(false)}
        onSubmitted={() => {
          setDetail((previous) => (previous ? { ...previous, reported: true } : previous))
          notify('Đã gửi báo cáo bộ quiz. Cảm ơn bạn đã góp ý.')
        }}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </LibraryLayout>
  )
}
