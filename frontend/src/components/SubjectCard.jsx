import { Link } from 'react-router-dom'
import LibraryIcon from './LibraryIcon'
import { formatDocumentNumber } from '../services/documentDisplay'

export default function SubjectCard({ subject, follows, onToggle }) {
  const followed = follows.ids.includes(subject.id)
  const cleanDescription = (subject.description || '').trim()
  const facultyLabel = subject.facultyName || 'Chưa cập nhật khoa'

  return (
    <article className="course-card">
      <div className="course-card__main">
        <div className="course-card__head">
          <h3>
            <Link className="course-card__title-link" to={`/subjects/${subject.id}`}>
              {subject.name}
            </Link>
          </h3>
          <button
            type="button"
            className={`course-card__follow${followed ? ' course-card__follow--active' : ''}`}
            aria-pressed={followed}
            disabled={!follows.ready || Boolean(follows.pending)}
            onClick={(event) => {
              event.stopPropagation()
              if (onToggle) onToggle(subject.id)
              else follows.toggle(subject.id)
            }}
          >
            <LibraryIcon name={followed ? 'check' : 'plus'} size={14} />
            {follows.pending === subject.id ? 'Đang lưu…' : followed ? 'Đang theo dõi' : 'Theo dõi'}
          </button>
        </div>
        <p className="course-card__faculty" title={facultyLabel}>
          {facultyLabel}
        </p>
        {cleanDescription && (
          <p className="course-card__description">{cleanDescription}</p>
        )}
      </div>
      <div className="course-card__meta">
        <div className="course-card__counts tabular-nums">
          <strong>{formatDocumentNumber(subject.documentCount)} tài liệu</strong>
          {typeof subject.followerCount === 'number' && (
            <span className="course-card__followers">
              {formatDocumentNumber(subject.followerCount)} theo dõi
            </span>
          )}
        </div>
        <Link className="course-card__detail" to={`/subjects/${subject.id}`}>
          Xem chi tiết môn học
          <LibraryIcon name="arrowRight" size={14} />
        </Link>
      </div>
    </article>
  )
}
