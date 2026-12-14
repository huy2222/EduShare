import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import DocumentComments from '../components/DocumentComments'
import DocumentPreview from '../components/DocumentPreview'
import DocumentSidebar from '../components/DocumentSidebar'
import RelatedQuizzesSection from '../components/RelatedQuizzesSection'
import LibraryIcon from '../components/LibraryIcon'
import PortalFooter from '../components/PortalFooter'
import ReportModal from '../components/ReportModal'
import Toast, { useToast } from '../components/Toast'
import { formatDocumentDate, formatDocumentNumber, formatDocumentSize, semesterLabels } from '../services/documentDisplay'
import {
  downloadPublishedDocument,
  getDocumentViewer,
  getPublishedDocument,
  rateDocument,
  setDocumentFavorite,
} from '../services/libraryApi'
import { recordDownloadEntry } from '../services/downloadHistory'
import { HomeHeader } from './HomePage'
import '../styles/document-detail.css'

const stars = [5, 4, 3, 2, 1, 0]

function Ratings({ summary, authenticated, value, onChange, onSubmit, busy, loginLink }) {
  return (
    <section className="reader-panel">
      <h2>Đánh giá</h2>
      <div className="reader-rating-summary">
        <div className="reader-rating-score">
          <strong>{summary.total ? `${formatDocumentNumber(summary.average)}/5` : '—'}</strong>
          <span className="reader-rating-stars" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((index) => {
              const filled = summary.total > 0 && index <= Math.round(summary.average)
              return (
                <span key={index} className={filled ? 'reader-star-icon--filled' : 'reader-star-icon--muted'}>
                  <LibraryIcon name="star" size={14} />
                </span>
              )
            })}
          </span>
          <small>{formatDocumentNumber(summary.total)} lượt đánh giá</small>
        </div>
        <ul className="reader-rating-breakdown">
          {stars.map((star) => (
            <li key={star}>
              <span>{star} sao</span>
              <progress max={summary.total || 1} value={summary.counts[star]} aria-label={`Tỷ lệ đánh giá ${star} sao`} />
              <span>{formatDocumentNumber(summary.counts[star])}</span>
            </li>
          ))}
        </ul>
      </div>
      {authenticated ? (
        <form className="reader-rate-form" onSubmit={onSubmit}>
          <fieldset disabled={busy}>
            <legend>Đánh giá của bạn</legend>
            {[...stars].reverse().map((star) => (
              <label key={star} className={`reader-star-pill${value === star ? ' reader-star--selected' : ''}`}>
                <input
                  type="radio"
                  className="sr-only"
                  name="rating"
                  value={star}
                  aria-label={`${star} sao`}
                  checked={value === star}
                  onChange={() => onChange(star)}
                />
                <span aria-hidden="true" className="reader-star-pill__content">
                  <span>{star}</span>
                  <LibraryIcon name="star" size={14} filled={value === star} />
                </span>
              </label>
            ))}
          </fieldset>
          <button className="reader-button reader-button--primary" disabled={busy || value === null}>Gửi đánh giá</button>
        </form>
      ) : <p>{loginLink('Đăng nhập để đánh giá')}</p>}
    </section>
  )
}

function DocumentDetail({ id, authenticated, currentUser, onLogout }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState(null)
  const [retry, setRetry] = useState(0)
  const [viewer, setViewer] = useState(null)
  const [viewerError, setViewerError] = useState('')
  const [viewerRetry, setViewerRetry] = useState(0)
  const [selectedRating, setSelectedRating] = useState(null)
  const [pending, setPending] = useState('')
  const [reportOpen, setReportOpen] = useState(false)
  const { toast, notify, dismiss } = useToast()

  useEffect(() => {
    let active = true
    getPublishedDocument(id)
      .then(({ result }) => { if (active) setDetail(result) })
      .catch((err) => { if (active) setError(err) })
    return () => { active = false }
  }, [id, retry])

  const loaded = detail !== null
  useEffect(() => {
    setViewer(null)
    setViewerError('')
    setSelectedRating(null)
    if (!authenticated || !loaded) return
    let active = true
    getDocumentViewer(id)
      .then(({ result }) => {
        if (!active) return
        setViewer(result)
        setSelectedRating(result.rating)
      })
      .catch((err) => { if (active) setViewerError(err.message) })
    return () => { active = false }
  }, [authenticated, currentUser?.id, id, loaded, viewerRetry])

  const loginLink = (label, className) => (
    <Link className={className} to="/login" state={{ returnTo: `/documents/${id}` }}>{label}</Link>
  )

  async function run(action, operation, message) {
    if (pending) return
    setPending(action)
    try {
      await operation()
      if (message) notify(message)
    } catch (err) {
      if (!err.sessionExpired) notify(err.message, true)
    } finally {
      setPending('')
    }
  }

  function submitRating(event) {
    event.preventDefault()
    if (!viewer || selectedRating === null) return
    run('rating', async () => {
      const { result } = await rateDocument(id, selectedRating)
      setDetail((previous) => ({ ...previous, ratings: result }))
      setViewer((previous) => previous && { ...previous, rating: selectedRating })
    }, 'Đã lưu đánh giá của bạn.')
  }

  const document = detail?.document
  return (
    <div className="home-page document-reader">
      <HomeHeader
        activePage="explore"
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
        searchInput={search}
        onSearchChange={(event) => setSearch(event.target.value)}
        onSearchSubmit={(event) => {
          event.preventDefault()
          navigate(`/explore?${new URLSearchParams({ query: search.trim() })}`)
        }}
      />
      <main id="main-content" className="reader-main">
        {error ? (
          <div className="reader-container">
            <nav className="reader-breadcrumb" aria-label="Đường dẫn">
              <Link to="/">Trang chủ</Link><span aria-hidden="true">›</span><Link to="/explore">Khám phá tài liệu</Link>
            </nav>
            <p className="reader-panel" role="alert">
              {error.status === 404 ? 'Tài liệu không tồn tại hoặc đã ngừng hiển thị.' : error.message}
              {error.status !== 404 && <button type="button" onClick={() => {
                setError(null)
                setRetry((value) => value + 1)
              }}>Thử lại</button>}
            </p>
          </div>
        ) : !document ? (
          <div className="reader-container">
            <p className="reader-panel" role="status">Đang tải tài liệu…</p>
          </div>
        ) : (
          <>
            <header className="reader-header-band">
              <div className="reader-container">
                <nav className="reader-breadcrumb" aria-label="Đường dẫn">
                  <Link to="/">Trang chủ</Link><span aria-hidden="true">›</span><Link to="/explore">Khám phá tài liệu</Link>
                  <span aria-hidden="true">›</span><span aria-current="page">{document.title}</span>
                </nav>
                <div className="reader-hero">
                  <div>
                    <div className="reader-tags">
                      <Link to={document.subjectId ? `/subjects/${document.subjectId}` : `/explore?${new URLSearchParams({ query: document.subjectCode })}`}>{document.subjectName} ({document.subjectCode})</Link>
                      <span>{document.fileType}</span>
                      {document.semester && <span>{semesterLabels[document.semester] || document.semester}</span>}
                      {document.academicYear && <span>{document.academicYear}</span>}
                    </div>
                    <h1>{document.title}</h1>
                    <div className="reader-hero__meta-row">
                      <p className="reader-byline">
                        <span className="reader-avatar" aria-hidden="true">{document.author.slice(0, 1)}</span>
                        <strong>{document.author}</strong>
                        <span aria-hidden="true">·</span>
                        <time dateTime={document.createdAt}>{formatDocumentDate(document.createdAt)}</time>
                        <span aria-hidden="true">·</span>
                        <span>{formatDocumentSize(document.fileSize)}</span>
                      </p>
                      <div className="reader-metrics">
                        <span>{formatDocumentNumber(document.downloads)} lượt tải</span>
                        <span>{formatDocumentNumber(document.views)} lượt xem</span>
                        <span className="reader-metrics__rating">
                          <LibraryIcon name="star" size={14} />
                          {formatDocumentNumber(detail.ratings.average)}/5 ({detail.ratings.total} đánh giá)
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="reader-actions">
                    {authenticated ? <button type="button" className="reader-button reader-button--primary" disabled={Boolean(pending)}
                      onClick={() => run('download', async () => {
                        await downloadPublishedDocument(id, document.fileName)
                        recordDownloadEntry({
                          id,
                          fileName: document.fileName,
                          title: document.title,
                          fileType: document.fileType,
                          fileSize: document.fileSize,
                          subjectCode: document.subjectCode,
                          subjectName: document.subjectName,
                        })
                        setDetail((previous) => ({
                          ...previous,
                          document: { ...previous.document, downloads: previous.document.downloads + 1 },
                        }))
                      }, 'Đã tải tài liệu thành công.')}>
                      <LibraryIcon name="download" size={16} />
                      <span>{pending === 'download' ? 'Đang tải…' : `Tải về (${formatDocumentSize(document.fileSize)})`}</span>
                    </button> : loginLink('Đăng nhập để tải về', 'reader-button reader-button--primary')}
                    {authenticated ? (
                      <button type="button" className="reader-button" disabled={!viewer || Boolean(pending)} aria-pressed={viewer?.favorite ?? false}
                        onClick={() => run('favorite', async () => {
                          const favorite = !viewer.favorite
                          await setDocumentFavorite(id, favorite)
                          setViewer((previous) => previous && { ...previous, favorite })
                        }, viewer?.favorite ? 'Đã bỏ yêu thích.' : 'Đã thêm vào yêu thích.')}>
                        <LibraryIcon name="heart" size={16} />
                        <span>{viewer?.favorite ? 'Đã yêu thích' : 'Thêm vào yêu thích'}</span>
                      </button>
                    ) : (
                      <Link className="reader-button" to="/login" state={{ returnTo: `/documents/${id}` }}>
                        <LibraryIcon name="heart" size={16} />
                        <span>Đăng nhập để lưu</span>
                      </Link>
                    )}
                    {authenticated && viewer && !viewer.isOwner && (
                      <button
                        type="button"
                        className={`reader-button ${viewer.reported ? 'reader-button--reported' : 'reader-button--subtle'}`}
                        disabled={Boolean(viewer.reported) || Boolean(pending)}
                        onClick={() => setReportOpen(true)}
                      >
                        <LibraryIcon name="flag" size={16} />
                        <span>{viewer.reported ? 'Đã báo cáo tài liệu' : 'Báo cáo tài liệu'}</span>
                      </button>
                    )}
                    {viewerError && <small role="alert">{viewerError} <button type="button" onClick={() => setViewerRetry((value) => value + 1)}>Thử lại</button></small>}
                  </div>
                </div>
              </div>
            </header>

            <div className="reader-stage">
              <div className="reader-container reader-columns">
                <div className="reader-content">
                  <DocumentPreview documentId={id} available={detail.previewAvailable} authenticated={authenticated} />
                  <Ratings summary={detail.ratings} authenticated={authenticated} value={selectedRating}
                    onChange={setSelectedRating} onSubmit={submitRating} busy={!viewer || Boolean(pending)} loginLink={loginLink} />
                  <DocumentComments key={currentUser?.id ?? (authenticated ? 'signed-in' : 'guest')}
                    documentId={id} authenticated={authenticated} loginLink={loginLink} notify={notify} />
                  <RelatedQuizzesSection
                    authenticated={authenticated}
                    documentId={id}
                    subjectId={document.subjectId}
                    documentTitle={document.title}
                    returnTo={`/documents/${id}`}
                  />
                </div>
                <DocumentSidebar document={document} uploader={detail.uploader} relatedDocuments={detail.relatedDocuments} />
              </div>
            </div>
          </>
        )}
      </main>
      <PortalFooter authenticated={authenticated} />
      <ReportModal
        open={reportOpen && Boolean(document)}
        targetType="DOCUMENT"
        targetId={id}
        targetLabel={document?.title || ''}
        onClose={() => setReportOpen(false)}
        onSubmitted={() => {
          setViewer((previous) => (previous ? { ...previous, reported: true } : previous))
          notify('Đã gửi báo cáo tài liệu. Cảm ơn bạn đã góp ý.')
        }}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  )
}

export default function DocumentDetailPage(props) {
  const { id } = useParams()
  return <DocumentDetail key={id} id={id} {...props} />
}
