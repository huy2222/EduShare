import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import LibraryIcon from './LibraryIcon'
import { CardGridSkeleton } from './LoadingSkeleton'
import {
  documentTypes,
  formatDocumentDate,
  formatDocumentNumber,
} from '../services/documentDisplay'
import { getPublishedDocuments } from '../services/libraryApi'

function ShareLinkButton({ documentId, title }) {
  const [status, setStatus] = useState('idle')

  const handleCopy = async (event) => {
    event.stopPropagation()
    const url = `${window.location.origin}/documents/${documentId}`
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(url)
      setStatus('copied')
      window.setTimeout(() => setStatus('idle'), 1800)
    } catch {
      setStatus('error')
      window.setTimeout(() => setStatus('idle'), 2400)
    }
  }

  const label = status === 'copied'
    ? `Đã sao chép liên kết ${title}`
    : status === 'error'
      ? `Không thể sao chép liên kết ${title}`
      : `Sao chép liên kết ${title}`

  const tooltip = status === 'copied'
    ? 'Đã sao chép liên kết'
    : status === 'error'
      ? 'Không thể sao chép tự động, vui lòng mở tài liệu để lấy liên kết'
      : 'Sao chép liên kết chia sẻ'

  return (
    <>
      <button
        type="button"
        className={`utex-card-share${status === 'copied' ? ' utex-card-share--copied' : ''}${status === 'error' ? ' utex-card-share--error' : ''}`}
        onClick={handleCopy}
        aria-label={label}
        title={tooltip}
      >
        {status === 'copied' ? (
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        ) : (
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {status === 'copied' ? 'Đã sao chép liên kết tài liệu.' : status === 'error' ? 'Không thể sao chép liên kết.' : ''}
      </span>
    </>
  )
}

export function DocumentCard({ document }) {
  const categoryLabel = document.documentType ? documentTypes[document.documentType] : ''
  const cleanSubject = (document.subjectName || '').trim()
  const rawDescription = (document.description || '').trim()
  const cleanDescription = rawDescription && rawDescription.toLocaleLowerCase('vi') !== cleanSubject.toLocaleLowerCase('vi')
    ? rawDescription
    : ''
  const hasRating = Number(document.averageRating) > 0

  return (
    <article className="document-card">
      <div className="document-card__main">
        <h3>
          <Link className="document-card__title-link" to={`/documents/${document.id}`}>
            {document.title}
          </Link>
        </h3>
        {cleanSubject && (
          <p className="document-card__subject" title={cleanSubject}>
            {cleanSubject}
          </p>
        )}
        {cleanDescription && (
          <p className="document-card__description">{cleanDescription}</p>
        )}
      </div>
      <div className="document-card__bottom">
        {(document.author || document.createdAt) && (
          <p className="document-card__byline">
            {document.author && <span className="document-card__author-name">{document.author}</span>}
            {document.author && document.createdAt && <span aria-hidden="true">·</span>}
            {document.createdAt && (
              <time className="tabular-nums" dateTime={document.createdAt}>
                {formatDocumentDate(document.createdAt)}
              </time>
            )}
          </p>
        )}
        <div className="document-card__footer">
          <div className="document-card__signals">
            {categoryLabel && (
              <span className={`document-card__category document-card__category--${document.documentType || 'DEFAULT'}`}>
                <span className="ed-type-dot" aria-hidden="true" />
                <span>{categoryLabel}</span>
              </span>
            )}
            <span className={`document-card__rating tabular-nums${hasRating ? ' document-card__rating--rated' : ''}`}>
              <LibraryIcon name="star" size={14} filled={hasRating} />
              <span>{formatDocumentNumber(document.averageRating)}/5</span>
            </span>
            <span className="document-card__downloads tabular-nums">
              {formatDocumentNumber(document.downloads)} lượt tải
            </span>
          </div>
          <div className="utex-card-actions">
            <ShareLinkButton documentId={document.id} title={document.title} />
          </div>
        </div>
      </div>
    </article>
  )
}

export function DocumentPagination({ page, hasNext, onChange, busy = false }) {
  if (page === 0 && !hasNext) return null
  return (
    <nav className="library-pagination" aria-label="Phân trang">
      <button type="button" disabled={busy || page === 0} onClick={() => onChange(page - 1)}>Trang trước</button>
      <span className="tabular-nums">Trang {page + 1}</span>
      <button type="button" disabled={busy || !hasNext} onClick={() => onChange(page + 1)}>Trang sau</button>
    </nav>
  )
}

export function PublishedDocumentList({ query, view = 'grid' }) {
  const [page, setPage] = useState(0)
  const [response, setResponse] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    getPublishedDocuments(query, page)
      .then(({ result }) => { if (active) setResponse(result) })
      .catch((err) => { if (active) setError(err.message) })
    return () => { active = false }
  }, [query, page, retry])

  function changePage(nextPage) {
    setResponse(null)
    setPage(nextPage)
  }

  if (error) {
    return (
      <div className="library-message" role="alert">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => {
            setError('')
            setRetry((value) => value + 1)
          }}
        >
          Thử lại
        </button>
      </div>
    )
  }
  if (!response) return <CardGridSkeleton count={3} label="Đang tải tài liệu…" view={view} />

  return (
    <>
      {response.items.length === 0 && (
        <div className="library-message">Chưa tìm thấy tài liệu đã duyệt phù hợp.</div>
      )}
      {response.items.length > 0 && (
        <div className={`home-grid home-grid--documents${view === 'list' ? ' utex-list-view' : ''}`}>
          {response.items.map((document) => <DocumentCard key={document.id} document={document} />)}
        </div>
      )}
      <DocumentPagination page={page} hasNext={response.hasNext} onChange={changePage} />
    </>
  )
}
