import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import LibraryIcon from '../components/LibraryIcon'
import PortalFooter from '../components/PortalFooter'
import Toast, { useToast } from '../components/Toast'
import useMediaQuery from '../hooks/useMediaQuery'
import { HomeHeader } from './HomePage'
import {
  checkQuizAnswer,
  getQuizAttempt,
  saveQuizAnswer,
  submitQuizAttempt,
} from '../services/quizApi'
import { formatTimer, modeLabels, questionTypeLabels } from '../services/quizDisplay'
import '../styles/quiz.css'

export default function QuizPlayPage(props) {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const attemptId = searchParams.get('attemptId') || ''
  const navigate = useNavigate()

  const [play, setPlay] = useState(null)
  const [questions, setQuestions] = useState([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingText, setSavingText] = useState('')
  const [checking, setChecking] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [remainingSeconds, setRemainingSeconds] = useState(null)
  const [lightboxImage, setLightboxImage] = useState(null)
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false)
  const [navigatorOpen, setNavigatorOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const isCompactLayout = useMediaQuery('(max-width: 960px)')

  const navigatorWrapRef = useRef(null)
  const shortcutWrapRef = useRef(null)

  useEffect(() => {
    if (!isCompactLayout) {
      setNavigatorOpen(false)
    }
  }, [isCompactLayout])

  const dialogRef = useRef(null)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => dialog.close?.()
  }, [confirmSubmitOpen, lightboxImage])

  const saveTimers = useRef(new Map())
  const autoSubmitted = useRef(false)
  const questionsRef = useRef(questions)
  questionsRef.current = questions

  const { toast, notify, dismiss } = useToast()

  useEffect(() => {
    if (!attemptId) {
      setError('Thiếu mã lượt làm bài.')
      setLoading(false)
      return undefined
    }
    const timers = saveTimers.current
    let active = true
    setLoading(true)
    setError('')
    getQuizAttempt(attemptId)
      .then((response) => {
        if (!active) return
        const state = response.result
        if (state.status === 'SUBMITTED') {
          navigate(`/quizzes/attempts/${encodeURIComponent(attemptId)}`, { replace: true })
          return
        }
        setPlay(state.play)
        setQuestions(state.play?.questions || [])
        setCurrentIndex(0)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Không thể tải bài làm.')
        setLoading(false)
      })
    return () => {
      active = false
      timers.forEach((timerId) => clearTimeout(timerId))
      timers.clear()
    }
  }, [attemptId, navigate])

  const handleSubmit = useCallback(async () => {
    if (submitting || !attemptId) return
    saveTimers.current.forEach((timerId) => clearTimeout(timerId))
    saveTimers.current.clear()
    setConfirmSubmitOpen(false)
    setSubmitting(true)
    try {
      const answers = questionsRef.current.map((q) => ({
        questionId: q.questionId,
        selectedOptionIds: q.selectedOptionIds || [],
        flagged: Boolean(q.flagged),
      }))
      await submitQuizAttempt(attemptId, answers)
      navigate(`/quizzes/attempts/${encodeURIComponent(attemptId)}`, { replace: true })
    } catch (err) {
      notify(err?.message || 'Không thể nộp bài. Vui lòng thử lại.', true)
      setSubmitting(false)
    }
  }, [attemptId, navigate, notify, submitting])

  useEffect(() => {
    if (!play || play.mode !== 'EXAM' || !play.timeLimitSeconds || !play.startedAt) {
      setRemainingSeconds(null)
      return undefined
    }
    const startedMs = Date.parse(play.startedAt)
    const endMs = Number.isFinite(startedMs)
      ? startedMs + play.timeLimitSeconds * 1000
      : Date.now() + play.timeLimitSeconds * 1000

    const updateTick = () => {
      const left = Math.max(0, Math.ceil((endMs - Date.now()) / 1000))
      setRemainingSeconds(left)
      if (left <= 0 && !autoSubmitted.current) {
        autoSubmitted.current = true
        handleSubmit()
      }
    }
    updateTick()
    const interval = setInterval(updateTick, 1000)
    return () => clearInterval(interval)
  }, [play, handleSubmit])

  const currentQuestion = questions[currentIndex] || null

  const scheduleSave = useCallback((questionId, selectedOptionIds, flagged) => {
    const existingTimer = saveTimers.current.get(questionId)
    if (existingTimer) clearTimeout(existingTimer)
    setSavingText('Đang lưu…')
    const timer = setTimeout(() => {
      saveTimers.current.delete(questionId)
      saveQuizAnswer(attemptId, questionId, { selectedOptionIds, flagged })
        .then(() => setSavingText('Đã lưu'))
        .catch(() => setSavingText('Lỗi tự động lưu'))
    }, 250)
    saveTimers.current.set(questionId, timer)
  }, [attemptId])

  const selectOption = useCallback((optionId) => {
    if (!currentQuestion) return
    if (play?.mode === 'PRACTICE' && currentQuestion.checked) return
    const qId = currentQuestion.questionId
    const prevSelected = currentQuestion.selectedOptionIds || []
    let nextSelected
    if (currentQuestion.questionType === 'MULTIPLE_CHOICE') {
      nextSelected = prevSelected.includes(optionId)
        ? prevSelected.filter((item) => item !== optionId)
        : [...prevSelected, optionId]
    } else {
      nextSelected = [optionId]
    }
    setQuestions((prev) => prev.map((q) => (
      q.questionId === qId ? { ...q, selectedOptionIds: nextSelected } : q
    )))
    scheduleSave(qId, nextSelected, Boolean(currentQuestion.flagged))
  }, [currentQuestion, play?.mode, scheduleSave])

  const toggleFlag = useCallback(() => {
    if (!currentQuestion) return
    const qId = currentQuestion.questionId
    const nextFlagged = !currentQuestion.flagged
    setQuestions((prev) => prev.map((q) => (
      q.questionId === qId ? { ...q, flagged: nextFlagged } : q
    )))
    scheduleSave(qId, currentQuestion.selectedOptionIds || [], nextFlagged)
  }, [currentQuestion, scheduleSave])

  async function handleCheck() {
    if (!currentQuestion || checking) return
    const selected = currentQuestion.selectedOptionIds || []
    if (selected.length === 0) {
      notify('Vui lòng chọn ít nhất một đáp án trước khi kiểm tra.', true)
      return
    }
    setChecking(true)
    try {
      const response = await checkQuizAnswer(attemptId, currentQuestion.questionId, selected)
      const res = response.result
      setQuestions((prev) => prev.map((q) => (
        q.questionId === currentQuestion.questionId
          ? {
              ...q,
              checked: true,
              isCorrect: res.isCorrect,
              correctOptionIds: res.correctOptionIds,
              explanation: res.explanation,
            }
          : q
      )))
    } catch (err) {
      notify(err?.message || 'Không thể kiểm tra đáp án.', true)
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (!navigatorOpen && !shortcutsOpen) return undefined
    const handlePointerDown = (event) => {
      if (navigatorOpen && navigatorWrapRef.current && !navigatorWrapRef.current.contains(event.target)) {
        setNavigatorOpen(false)
      }
      if (shortcutsOpen && shortcutWrapRef.current && !shortcutWrapRef.current.contains(event.target)) {
        setShortcutsOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [navigatorOpen, shortcutsOpen])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (lightboxImage) {
          setLightboxImage(null)
          return
        }
        if (confirmSubmitOpen) {
          setConfirmSubmitOpen(false)
          return
        }
        if (navigatorOpen) {
          setNavigatorOpen(false)
          return
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false)
          return
        }
      }
      if (lightboxImage || confirmSubmitOpen) return
      const tag = event.target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (!currentQuestion) return

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setCurrentIndex((i) => Math.max(0, i - 1))
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
        return
      }
      const num = Number(event.key)
      if (num >= 1 && num <= currentQuestion.options.length) {
        event.preventDefault()
        selectOption(currentQuestion.options[num - 1].id)
        return
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
        const letterIdx = event.key.toUpperCase().charCodeAt(0) - 65
        if (letterIdx >= 0 && letterIdx < currentQuestion.options.length) {
          event.preventDefault()
          selectOption(currentQuestion.options[letterIdx].id)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [currentQuestion, questions.length, selectOption, lightboxImage, confirmSubmitOpen, navigatorOpen, shortcutsOpen])

  const unansweredCount = useMemo(
    () => questions.filter((q) => !q.selectedOptionIds || q.selectedOptionIds.length === 0).length,
    [questions],
  )
  const flaggedCount = useMemo(
    () => questions.filter((q) => Boolean(q.flagged)).length,
    [questions],
  )

  const renderNavigatorBody = (closeOnSelect = false) => (
    <>
      <div className="quiz-navigator__grid">
        {questions.map((q, idx) => {
          const answered = q.selectedOptionIds && q.selectedOptionIds.length > 0
          const classes = ['quiz-nav-dot']
          if (idx === currentIndex) classes.push('quiz-nav-dot--current')
          else if (answered) classes.push('quiz-nav-dot--answered')
          if (q.flagged) classes.push('quiz-nav-dot--flagged')
          return (
            <button
              key={q.questionId}
              type="button"
              className={classes.join(' ')}
              aria-label={`Đến câu ${idx + 1}${answered ? ', đã trả lời' : ''}${q.flagged ? ', đã đánh dấu' : ''}`}
              aria-current={idx === currentIndex ? 'step' : undefined}
              onClick={() => {
                setCurrentIndex(idx)
                if (closeOnSelect) setNavigatorOpen(false)
              }}
            >
              {idx + 1}
            </button>
          )
        })}
      </div>
      <div className="quiz-floating-nav__stats tabular-nums">
        <span>Đã trả lời: <strong>{questions.length - unansweredCount}/{questions.length}</strong></span>
        <span>Chưa trả lời: <strong>{unansweredCount}</strong></span>
        {flaggedCount > 0 && (
          <span className="quiz-floating-nav__flagged">
            Đã đánh dấu: <strong>{flaggedCount}</strong>
          </span>
        )}
      </div>
    </>
  )

  return (
    <div className="home-page library-page">
      <HomeHeader activePage="quizzes" {...props} hideSearch />
      <main id="main-content" className="quiz-play-shell">
        {loading ? (
          <p className="quiz-related-status">Đang chuẩn bị bài làm…</p>
        ) : error ? (
          <div className="quiz-alert quiz-alert--error" role="alert">
            {error}{' '}
            <Link to={`/quizzes/${id}`}>Quay lại chi tiết bộ quiz</Link>
          </div>
        ) : play && currentQuestion && (
          <>
            <header className="quiz-play-topbar">
              <div className="quiz-play-topbar__title">
                <h1>{play.quizTitle}</h1>
                <div className="quiz-play-topbar__meta">
                  <span className="ed-code-tag">{play.subjectCode}</span>
                  <span>{modeLabels[play.mode] || play.mode}</span>
                  <span>Câu {currentIndex + 1}/{questions.length}</span>
                  {savingText && <span aria-live="polite">· {savingText}</span>}
                </div>
              </div>

              <div className="quiz-question-card__controls">
                {remainingSeconds !== null && (
                  <span
                    className={`quiz-timer${remainingSeconds <= 60 ? ' quiz-timer--urgent' : ''}`}
                    aria-live="off"
                  >
                    <LibraryIcon name="clock" size={16} />
                    <span>{formatTimer(remainingSeconds)}</span>
                  </span>
                )}
                <div className="quiz-shortcut-wrap" ref={shortcutWrapRef}>
                  <button
                    type="button"
                    className={`quiz-shortcut-btn${shortcutsOpen ? ' quiz-shortcut-btn--active' : ''}`}
                    aria-label="Xem phím tắt"
                    aria-expanded={shortcutsOpen}
                    aria-controls="quiz-shortcuts-popover"
                    title="Phím tắt làm bài"
                    onClick={() => setShortcutsOpen((open) => !open)}
                  >
                    <LibraryIcon name="help" size={18} />
                  </button>

                  {shortcutsOpen && (
                    <div
                      id="quiz-shortcuts-popover"
                      className="quiz-shortcut-popover"
                      role="region"
                      aria-label="Phím tắt làm bài"
                    >
                      <div className="quiz-shortcut-popover__head">
                        <strong>Phím tắt</strong>
                        <button
                          type="button"
                          className="quiz-icon-btn"
                          aria-label="Đóng bảng phím tắt"
                          onClick={() => setShortcutsOpen(false)}
                        >
                          <LibraryIcon name="close" size={14} />
                        </button>
                      </div>
                      <ul className="quiz-shortcut-list">
                        <li>
                          <kbd>1–{currentQuestion.options.length}</kbd>
                          <span>hoặc</span>
                          <kbd>A–{String.fromCharCode(64 + currentQuestion.options.length)}</kbd>
                          <span>Chọn đáp án</span>
                        </li>
                        <li>
                          <kbd>←</kbd>
                          <kbd>→</kbd>
                          <span>Câu trước / Câu tiếp theo</span>
                        </li>
                        <li>
                          <kbd>Esc</kbd>
                          <span>Đóng bảng đang mở</span>
                        </li>
                      </ul>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="library-button library-button--primary"
                  disabled={submitting}
                  onClick={() => {
                    if (unansweredCount > 0) {
                      setConfirmSubmitOpen(true)
                    } else {
                      handleSubmit()
                    }
                  }}
                >
                  {submitting ? 'Đang nộp bài…' : 'Nộp bài'}
                </button>
              </div>
            </header>

            <div className="quiz-play-grid">
              <section className="quiz-stage-card" aria-labelledby="play-question-heading">
                <div className="quiz-stage-card__top">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <h2 id="play-question-heading" style={{ margin: 0, fontSize: 16 }}>
                      Câu {currentIndex + 1}
                    </h2>
                    <span className="quiz-badge">
                      {questionTypeLabels[currentQuestion.questionType] || currentQuestion.questionType}
                    </span>
                    <span className="quiz-badge">{currentQuestion.points} điểm</span>
                  </div>
                  <button
                    type="button"
                    className={`quiz-icon-btn quiz-flag-btn${currentQuestion.flagged ? ' quiz-flag-btn--active' : ''}`}
                    aria-pressed={Boolean(currentQuestion.flagged)}
                    onClick={toggleFlag}
                  >
                    <LibraryIcon name="flag" size={14} filled={Boolean(currentQuestion.flagged)} />
                    <span>Đánh dấu</span>
                  </button>
                </div>

                <p className="quiz-stage-card__content">{currentQuestion.content}</p>

                {currentQuestion.imageUrl && (
                  <button
                    type="button"
                    className="quiz-question-image"
                    aria-label="Phóng to hình minh họa câu hỏi"
                    onClick={() => setLightboxImage({
                      src: currentQuestion.imageUrl,
                      alt: currentQuestion.imageAlt || `Hình minh họa câu ${currentIndex + 1}`,
                    })}
                  >
                    <img
                      src={currentQuestion.imageUrl}
                      alt={currentQuestion.imageAlt || `Hình minh họa câu ${currentIndex + 1}`}
                    />
                  </button>
                )}

                <div
                  className="quiz-choice-list"
                  role={currentQuestion.questionType === 'MULTIPLE_CHOICE' ? 'group' : 'radiogroup'}
                  aria-label="Các phương án trả lời"
                >
                  {currentQuestion.options.map((option, optIdx) => {
                    const selected = (currentQuestion.selectedOptionIds || []).includes(option.id)
                    const isChecked = play.mode === 'PRACTICE' && currentQuestion.checked
                    const isCorrectOption = isChecked && (currentQuestion.correctOptionIds || []).includes(option.id)
                    const isWrongSelected = isChecked && selected && !isCorrectOption

                    let stateClass = ''
                    if (isCorrectOption) stateClass = ' quiz-choice-btn--correct'
                    else if (isWrongSelected) stateClass = ' quiz-choice-btn--wrong'
                    else if (selected) stateClass = ' quiz-choice-btn--selected'

                    return (
                      <button
                        key={option.id}
                        type="button"
                        role={currentQuestion.questionType === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
                        aria-checked={selected}
                        disabled={isChecked}
                        className={`quiz-choice-btn${stateClass}`}
                        onClick={() => selectOption(option.id)}
                      >
                        <span className="quiz-choice-btn__key">{String.fromCharCode(65 + optIdx)}</span>
                        <span>{option.content}</span>
                        {isCorrectOption && <span className="quiz-badge quiz-badge--success">Đáp án đúng</span>}
                        {isWrongSelected && <span className="quiz-badge quiz-badge--danger">Chưa đúng</span>}
                      </button>
                    )
                  })}
                </div>

                {play.mode === 'PRACTICE' && !currentQuestion.checked && (
                  <div>
                    <button
                      type="button"
                      className="library-button"
                      disabled={checking}
                      onClick={handleCheck}
                    >
                      <LibraryIcon name="check" size={16} />
                      <span>{checking ? 'Đang kiểm tra…' : 'Kiểm tra đáp án'}</span>
                    </button>
                  </div>
                )}

                {play.mode === 'PRACTICE' && currentQuestion.checked && (
                  <div
                    className={`quiz-feedback-box ${currentQuestion.isCorrect ? 'quiz-feedback-box--correct' : 'quiz-feedback-box--wrong'}`}
                    role="status"
                  >
                    <strong>
                      {currentQuestion.isCorrect ? 'Chính xác!' : 'Chưa chính xác'}
                    </strong>
                    {currentQuestion.explanation && (
                      <p>{currentQuestion.explanation}</p>
                    )}
                  </div>
                )}

                <div className="quiz-stage-nav">
                  <button
                    type="button"
                    className="library-button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  >
                    Câu trước
                  </button>
                  <button
                    type="button"
                    className="library-button"
                    disabled={currentIndex === questions.length - 1}
                    onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  >
                    Câu tiếp theo
                  </button>
                </div>
              </section>

              {!isCompactLayout && (
                <aside className="quiz-navigator quiz-navigator--sidebar" aria-label="Bảng điều hướng câu hỏi">
                  <h2>Danh sách câu hỏi</h2>
                  {renderNavigatorBody(false)}
                </aside>
              )}
            </div>

            {isCompactLayout && (
              <div className="quiz-floating-nav" ref={navigatorWrapRef}>
                <button
                  type="button"
                  className={`quiz-floating-nav__trigger${navigatorOpen ? ' quiz-floating-nav__trigger--open' : ''}`}
                  aria-expanded={navigatorOpen}
                  aria-controls="quiz-floating-navigator-panel"
                  onClick={() => setNavigatorOpen((open) => !open)}
                >
                  <LibraryIcon name="layers" size={16} />
                  <span>Danh sách câu</span>
                  <span className="quiz-floating-nav__count tabular-nums">
                    {currentIndex + 1}/{questions.length}
                  </span>
                </button>

                {navigatorOpen && (
                  <aside
                    id="quiz-floating-navigator-panel"
                    className="quiz-navigator quiz-floating-nav__panel"
                    aria-label="Bảng điều hướng câu hỏi"
                  >
                    <div className="quiz-floating-nav__header">
                      <h2>Danh sách câu hỏi</h2>
                      <button
                        type="button"
                        className="quiz-icon-btn"
                        aria-label="Đóng danh sách câu hỏi"
                        onClick={() => setNavigatorOpen(false)}
                      >
                        <LibraryIcon name="close" size={15} />
                      </button>
                    </div>
                    {renderNavigatorBody(true)}
                  </aside>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {confirmSubmitOpen && (
        <dialog ref={dialogRef} className="quiz-dialog" aria-labelledby="submit-confirm-title"
          onCancel={() => setConfirmSubmitOpen(false)}>
          <h2 id="submit-confirm-title" style={{ margin: '0 0 8px', fontSize: 18 }}>Xác nhận nộp bài</h2>
          <p style={{ margin: 0, color: 'var(--ed-ink-secondary)', fontSize: 14 }}>
            Bạn còn <strong>{unansweredCount}</strong> câu hỏi chưa trả lời. Bạn vẫn muốn nộp bài ngay?
          </p>
          <div className="quiz-dialog__actions">
            <button type="button" className="library-button" onClick={() => setConfirmSubmitOpen(false)}>
              Làm tiếp
            </button>
            <button
              type="button"
              className="library-button library-button--primary"
              disabled={submitting}
              onClick={handleSubmit}
            >
              Nộp bài ngay
            </button>
          </div>
        </dialog>
      )}

      {lightboxImage && (
        <dialog
          ref={dialogRef}
          onCancel={() => setLightboxImage(null)}
          className="quiz-dialog quiz-dialog--image"
          aria-label={lightboxImage.alt}
          onClick={() => setLightboxImage(null)}
        >
          <img src={lightboxImage.src} alt={lightboxImage.alt} />
          <div className="quiz-dialog__actions">
            <button type="button" className="library-button" onClick={() => setLightboxImage(null)}>
              Đóng ảnh
            </button>
          </div>
        </dialog>
      )}

      <PortalFooter authenticated={props.authenticated} />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  )
}
