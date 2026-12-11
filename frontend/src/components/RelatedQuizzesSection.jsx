import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import LibraryIcon from './LibraryIcon'
import QuizCard from './QuizCard'
import { getQuizzes } from '../services/quizApi'
import '../styles/quiz.css'

export default function RelatedQuizzesSection({
  authenticated,
  subjectId,
  subjectName,
  documentId,
  documentTitle,
  returnTo,
}) {
  const [state, setState] = useState({ loading: false, items: [], total: 0, error: '' })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!authenticated) return undefined
    let active = true
    setState((prev) => ({ ...prev, loading: true, error: '' }))
    const filters = { size: 4 }
    if (documentId) {
      filters.sourceDocumentId = documentId
    } else if (subjectId) {
      filters.subjectId = subjectId
    }
    getQuizzes(filters)
      .then((response) => {
        if (!active) return
        setState({
          loading: false,
          items: response.result?.items || [],
          total: response.result?.totalElements || 0,
          error: '',
        })
      })
      .catch((error) => {
        if (!active) return
        setState({
          loading: false,
          items: [],
          total: 0,
          error: error?.message || 'Không thể tải danh sách quiz.',
        })
      })
    return () => {
      active = false
    }
  }, [authenticated, subjectId, documentId, reloadKey])

  const createParams = new URLSearchParams()
  if (subjectId) createParams.set('subjectId', subjectId)
  if (documentId) createParams.set('documentId', documentId)
  const createUrl = `/quizzes/new${createParams.toString() ? `?${createParams}` : ''}`
  const exploreParams = new URLSearchParams()
  if (subjectId && !documentId) exploreParams.set('subjectId', subjectId)
  const exploreUrl = `/quizzes${exploreParams.toString() ? `?${exploreParams}` : ''}`

  const heading = documentId ? 'Trắc nghiệm ôn tập từ tài liệu này' : `Trắc nghiệm ôn tập môn ${subjectName || ''}`

  return (
    <section className="quiz-related-section" aria-labelledby="related-quizzes-heading">
      <div className="quiz-related-section__header">
        <div>
          <h2 id="related-quizzes-heading">{heading}</h2>
          <p>
            {documentId
              ? `Luyện tập câu hỏi trắc nghiệm gắn với "${documentTitle || 'tài liệu này'}".`
              : 'Ôn tập kiến thức qua các bộ câu hỏi trắc nghiệm do cộng đồng sinh viên chia sẻ.'}
          </p>
        </div>
        {authenticated && (
          <div className="quiz-related-section__actions">
            <Link className="library-button" to={exploreUrl}>
              Xem kho quiz
            </Link>
            <Link className="library-button library-button--primary" to={createUrl}>
              <LibraryIcon name="plus" size={16} />
              <span>{documentId ? 'Tạo quiz từ tài liệu' : 'Tạo quiz môn này'}</span>
            </Link>
          </div>
        )}
      </div>

      {!authenticated ? (
        <div className="quiz-related-guest">
          <p>Đăng nhập tài khoản EduShare để xem và làm bài các bộ trắc nghiệm ôn tập.</p>
          <Link className="library-button library-button--primary" to="/login" state={{ returnTo }}>
            Đăng nhập để làm quiz
          </Link>
        </div>
      ) : state.loading ? (
        <p className="quiz-related-status">Đang tải danh sách bộ quiz…</p>
      ) : state.error ? (
        <div className="quiz-related-status" role="alert">
          <span>{state.error}</span>
          <button type="button" className="library-button" onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </button>
        </div>
      ) : state.items.length === 0 ? (
        <div className="quiz-related-empty">
          <p>
            {documentId
              ? 'Chưa có bộ quiz nào gắn với tài liệu này.'
              : 'Chưa có bộ quiz nào cho môn học này.'}
          </p>
          <Link className="library-button" to={createUrl}>
            Tạo bộ quiz đầu tiên
          </Link>
        </div>
      ) : (
        <div className="quiz-grid quiz-grid--compact">
          {state.items.map((quiz) => (
            <QuizCard key={quiz.id} quiz={quiz} />
          ))}
        </div>
      )}
    </section>
  )
}
