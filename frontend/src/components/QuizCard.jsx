import { Link } from 'react-router-dom'
import LibraryIcon from './LibraryIcon'
import {
  difficultyLabels,
  formatQuizDate,
  formatQuizDuration,
  formatQuizNumber,
} from '../services/quizDisplay'

export default function QuizCard({ quiz }) {
  const difficultyLabel = difficultyLabels[quiz.difficulty] || quiz.difficulty
  return (
    <article className="quiz-card">
      <div className="quiz-card__top">
        <span className="quiz-card__subject">{quiz.subjectName}</span>
        <span className={`quiz-badge quiz-badge--${(quiz.difficulty || 'INTERMEDIATE').toLowerCase()}`}>
          {difficultyLabel}
        </span>
      </div>

      <div className="quiz-card__body">
        <h3>
          <Link className="quiz-card__title" to={`/quizzes/${quiz.id}`}>
            {quiz.title}
          </Link>
        </h3>
        {quiz.description && (
          <p className="quiz-card__description">{quiz.description}</p>
        )}
        {quiz.sourceDocumentTitle && (
          <p className="quiz-card__source">
            <LibraryIcon name="document" size={14} />
            <span>Tài liệu: {quiz.sourceDocumentTitle}</span>
          </p>
        )}
      </div>

      <div className="quiz-card__footer">
        <div className="quiz-card__stats tabular-nums">
          <span>
            <LibraryIcon name="layers" size={14} />
            {formatQuizNumber(quiz.questionCount)} câu
          </span>
          <span>
            <LibraryIcon name="clock" size={14} />
            {formatQuizDuration(quiz.timeLimitSeconds)}
          </span>
          <span>
            <LibraryIcon name="users" size={14} />
            {formatQuizNumber(quiz.attemptCount)} lượt làm
          </span>
        </div>
        <div className="quiz-card__byline">
          <span>{quiz.creatorName}</span>
          {(quiz.publishedAt || quiz.createdAt) && (
            <>
              <span aria-hidden="true">·</span>
              <time dateTime={quiz.publishedAt || quiz.createdAt}>
                {formatQuizDate(quiz.publishedAt || quiz.createdAt)}
              </time>
            </>
          )}
        </div>
      </div>
    </article>
  )
}
