import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import LibraryIcon from '../components/LibraryIcon'
import LibraryLayout from '../components/LibraryLayout'
import Toast, { useToast } from '../components/Toast'
import { getQuizAttempt, startQuizAttempt } from '../services/quizApi'
import {
  formatQuizDecimal,
  formatQuizDuration,
  formatQuizNumber,
  formatScoreOutOfTen,
  modeLabels,
  questionTypeLabels,
} from '../services/quizDisplay'
import '../styles/quiz.css'

export default function QuizResultPage(props) {
  const { attemptId } = useParams()
  const navigate = useNavigate()
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [retrying, setRetrying] = useState('')
  const { toast, notify, dismiss } = useToast()

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getQuizAttempt(attemptId)
      .then((response) => {
        if (!active) return
        const state = response.result
        if (state.status === 'IN_PROGRESS' && state.play) {
          navigate(`/quizzes/${state.play.quizId}/play?attemptId=${encodeURIComponent(attemptId)}`, { replace: true })
          return
        }
        setResult(state.result)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Không thể tải kết quả làm bài.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [attemptId, navigate])

  const filteredQuestions = useMemo(() => {
    if (!result?.questions) return []
    if (filter === 'wrong') return result.questions.filter((q) => !q.isCorrect)
    if (filter === 'correct') return result.questions.filter((q) => q.isCorrect)
    return result.questions
  }, [result, filter])

  async function handleRetry(onlyWrong) {
    if (!result) return
    setRetrying(onlyWrong ? 'wrong' : 'all')
    try {
      const response = await startQuizAttempt(result.quizId, {
        mode: result.mode,
        retryWrongOfAttemptId: onlyWrong ? result.attemptId : null,
      })
      const nextAttemptId = response.result?.attemptId
      navigate(`/quizzes/${result.quizId}/play?attemptId=${encodeURIComponent(nextAttemptId)}`)
    } catch (err) {
      notify(err?.message || 'Không thể tạo lượt làm lại.', true)
      setRetrying('')
    }
  }

  const wrongAndSkipped = (result?.wrongCount || 0) + (result?.skippedCount || 0)

  return (
    <LibraryLayout
      {...props}
      activePage="quizzes"
      breadcrumbs={[
        { label: 'Trắc nghiệm', to: '/quizzes' },
        ...(result ? [{ label: result.quizTitle, to: `/quizzes/${result.quizId}` }] : []),
        { label: 'Kết quả làm bài' },
      ]}
    >
      {loading ? (
        <p className="quiz-related-status">Đang tải kết quả…</p>
      ) : error ? (
        <div className="quiz-alert quiz-alert--error" role="alert">{error}</div>
      ) : result && (
        <>
          <section className="quiz-result-summary">
            <div className="quiz-heading" style={{ marginBottom: 0 }}>
              <div>
                <h1>Kết quả: {result.quizTitle}</h1>
                <p>
                  <span className="ed-code-tag">{result.subjectCode}</span>{' '}
                  <span>{result.subjectName}</span> · Chế độ {modeLabels[result.mode] || result.mode}
                  {result.durationSeconds != null ? ` · Thời gian làm ${formatQuizDuration(result.durationSeconds)}` : ''}
                </p>
              </div>
              <div className="quiz-heading__actions">
                <Link className="library-button" to={`/quizzes/${result.quizId}`}>
                  Chi tiết bộ Quiz
                </Link>
                {wrongAndSkipped > 0 && (
                  <button
                    type="button"
                    className="library-button"
                    disabled={Boolean(retrying)}
                    onClick={() => handleRetry(true)}
                  >
                    {retrying === 'wrong' ? 'Đang tạo…' : `Làm lại câu sai (${wrongAndSkipped})`}
                  </button>
                )}
                <button
                  type="button"
                  className="library-button library-button--primary"
                  disabled={Boolean(retrying)}
                  onClick={() => handleRetry(false)}
                >
                  {retrying === 'all' ? 'Đang tạo…' : 'Làm lại toàn bộ'}
                </button>
              </div>
            </div>

            <div className="quiz-result-metrics tabular-nums">
              <div className="quiz-metric-tile">
                <strong>{formatScoreOutOfTen(result.score, result.maxScore, result.scoreOutOfTen)}</strong>
                <span>Điểm (thang 10)</span>
              </div>
              <div className="quiz-metric-tile">
                <strong>{result.percentage}%</strong>
                <span>Tỷ lệ đạt</span>
              </div>
              <div className="quiz-metric-tile">
                <strong>{formatQuizNumber(result.correctCount)}/{formatQuizNumber(result.totalQuestions)}</strong>
                <span>Số câu đúng</span>
              </div>
              <div className="quiz-metric-tile">
                <strong>{formatQuizNumber(wrongAndSkipped)}</strong>
                <span>Sai hoặc bỏ qua</span>
              </div>
            </div>

            {result.sourceDocumentId && (
              <div className="quiz-related-empty" style={{ background: 'var(--ed-surface)' }}>
                <span>
                  Cần xem lại lý thuyết? Mở tài liệu nguồn:{' '}
                  <Link to={`/documents/${result.sourceDocumentId}`}>
                    <strong>{result.sourceDocumentTitle || 'Xem tài liệu'}</strong>
                  </Link>
                </span>
              </div>
            )}
          </section>

          <div className="quiz-review-filters" role="group" aria-label="Lọc câu hỏi đã làm">
            <button
              type="button"
              className={`library-button${filter === 'all' ? ' library-button--selected' : ''}`}
              onClick={() => setFilter('all')}
            >
              Tất cả ({result.questions.length})
            </button>
            <button
              type="button"
              className={`library-button${filter === 'wrong' ? ' library-button--selected' : ''}`}
              onClick={() => setFilter('wrong')}
            >
              Câu sai / Bỏ qua ({wrongAndSkipped})
            </button>
            <button
              type="button"
              className={`library-button${filter === 'correct' ? ' library-button--selected' : ''}`}
              onClick={() => setFilter('correct')}
            >
              Câu đúng ({result.correctCount})
            </button>
          </div>

          <section className="quiz-review-list" aria-label="Chi tiết từng câu hỏi">
            {filteredQuestions.map((question) => (
              <article key={question.questionId} className="quiz-stage-card">
                <div className="quiz-stage-card__top">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <strong>Câu {question.orderIndex + 1}</strong>
                    <span className="quiz-badge">
                      {questionTypeLabels[question.questionType] || question.questionType}
                    </span>
                  </div>
                  <span
                    className={`quiz-badge ${question.isCorrect ? 'quiz-badge--success' : 'quiz-badge--danger'}`}
                  >
                    <LibraryIcon name={question.isCorrect ? 'check' : 'close'} size={14} />
                    <span>
                      {question.isCorrect
                        ? `Đúng (+${formatQuizDecimal(result.maxScore > 0 ? (question.pointsEarned * 10) / result.maxScore : 0)} điểm)`
                        : question.skipped
                          ? 'Chưa trả lời'
                          : 'Chưa đúng'}
                    </span>
                  </span>
                </div>

                <p className="quiz-stage-card__content">{question.content}</p>

                {question.imageUrl && (
                  <div className="quiz-question-image" style={{ cursor: 'default' }}>
                    <img
                      src={question.imageUrl}
                      alt={question.imageAlt || `Hình minh họa câu ${question.orderIndex + 1}`}
                    />
                  </div>
                )}

                <div className="quiz-choice-list">
                  {question.options.map((opt, idx) => {
                    let cls = 'quiz-choice-btn'
                    if (opt.correct) cls += ' quiz-choice-btn--correct'
                    else if (opt.selected && !opt.correct) cls += ' quiz-choice-btn--wrong'
                    return (
                      <div key={opt.id} className={cls} style={{ cursor: 'default' }}>
                        <span className="quiz-choice-btn__key">{String.fromCharCode(65 + idx)}</span>
                        <span>{opt.content}</span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {opt.selected && <span className="quiz-badge">Bạn chọn</span>}
                          {opt.correct && <span className="quiz-badge quiz-badge--success">Đáp án đúng</span>}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {question.explanation && (
                  <div className="quiz-feedback-box quiz-feedback-box--correct" style={{ borderColor: 'var(--ed-border-strong)', background: 'var(--ed-surface-subtle)', color: 'var(--ed-ink)' }}>
                    <strong>Giải thích</strong>
                    <p>{question.explanation}</p>
                  </div>
                )}
              </article>
            ))}
          </section>
        </>
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </LibraryLayout>
  )
}
