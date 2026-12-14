import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DocumentPagination } from '../components/DocumentCards'
import { formatDocumentNumber, formatDocumentSize } from '../services/documentDisplay'
import { downloadPublishedDocument, getFavoriteDocuments, setDocumentFavorite } from '../services/libraryApi'
import PersonalLibraryLayout from '../components/PersonalLibraryLayout'
import '../styles/settings-favorites.css'

function FavIcon({ name, size = 16, filled = false }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    heart: <path d="M12 20.5s-7.5-4.7-9.5-9.2C1 7.9 3.2 4.5 6.8 4.5c2 0 3.7 1.1 5.2 2.8 1.5-1.7 3.2-2.8 5.2-2.8 3.6 0 5.8 3.4 4.3 6.8-2 4.5-9.5 9.2-9.5 9.2Z" />,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" />,
    download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>,
    bookmark: <path d="M6 3h12v18l-6-4-6 4Z" />,
  }
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

export function FavoriteDocumentsPage({ authenticated = false, currentUser, authLoading = false, onLogout = () => {} }) {
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(null)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!authenticated) return
    let active = true
    getFavoriteDocuments(query, page)
      .then(({ result }) => {
        if (!active) return
        if (!result.items.length && page > 0) {
          setPage(page - 1)
        } else {
          setData(result)
        }
      })
      .catch((error) => { if (active) setLoadError(error.message) })
    return () => { active = false }
  }, [authenticated, query, page, revision])

  async function act(id, operation) {
    if (busy) return
    setBusy(id)
    setActionError('')
    try {
      await operation()
    } catch (error) {
      setActionError(error.message)
    } finally {
      setBusy(null)
    }
  }

  function removeFavorite(id) {
    act(id, async () => {
      await setDocumentFavorite(id, false)
      setData(null)
      setRevision((value) => value + 1)
    })
  }

  return (
    <PersonalLibraryLayout active="favorites" authenticated={authenticated} currentUser={currentUser} onLogout={onLogout}>
      {authenticated && (
        <form
          className="pl-toolbar"
          role="search"
          onSubmit={(event) => {
            event.preventDefault()
            const nextQuery = searchInput.trim()
            if (nextQuery === query || busy) return
            setData(null)
            setLoadError('')
            setActionError('')
            setPage(0)
            setQuery(nextQuery)
          }}
        >
          <div className="pl-pills">
            {data && (
              <span className="pl-count-note" style={{ margin: 0 }}>
                <strong>{data.total}</strong> tài liệu đã lưu
              </span>
            )}
          </div>
          <div className="pl-controls">
            <label className="pl-search">
              <FavIcon name="search" size={16} />
              <input
                aria-label="Tìm kiếm tài liệu yêu thích"
                placeholder="Tìm kiếm tài liệu yêu thích…"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </label>
            <button type="submit" className="pl-btn pl-btn--primary" disabled={Boolean(busy)}>
              Tìm kiếm
            </button>
          </div>
        </form>
      )}

      {authLoading ? (
        <div className="pl-empty" role="status"><strong>Đang kiểm tra đăng nhập…</strong></div>
      ) : !authenticated ? (
        <div className="pl-empty">
          <FavIcon name="bookmark" size={28} />
          <strong>Đăng nhập để xem tài liệu yêu thích</strong>
          <p>Lưu lại giáo trình, đề thi và tài liệu ôn tập quan trọng để truy cập nhanh bất cứ lúc nào.</p>
          <Link className="pl-btn pl-btn--primary" to="/login" state={{ returnTo: '/favorites' }}>
            Đăng nhập
          </Link>
        </div>
      ) : loadError ? (
        <div className="pl-alert" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="pl-btn"
            onClick={() => {
              setLoadError('')
              setRevision((value) => value + 1)
            }}
          >
            Thử lại
          </button>
        </div>
      ) : !data ? (
        <div className="pl-empty" role="status"><strong>Đang tải tài liệu yêu thích…</strong></div>
      ) : (
        <>
          {actionError && <div className="pl-alert" role="alert"><span>{actionError}</span></div>}
          {data.items.length > 0 ? (
            <section className="pl-fav-grid" aria-label="Danh sách tài liệu yêu thích">
              {data.items.map((document) => (
                <article className="pl-fav-card" key={document.id}>
                  <div>
                    <div className="pl-fav-card__top">
                      <div className="pl-doc-card__tags">
                        <span className="pl-code-badge">{document.subjectCode}</span>
                        <span className="pl-type-badge">{document.fileType}</span>
                        <span className="pl-size-label">{formatDocumentSize(document.fileSize)}</span>
                      </div>
                      <button
                        aria-label={`Bỏ lưu ${document.title}`}
                        className="pl-fav-card__save-btn"
                        disabled={Boolean(busy)}
                        onClick={() => removeFavorite(document.id)}
                        type="button"
                      >
                        <FavIcon name="heart" size={17} filled />
                      </button>
                    </div>
                    <Link className="pl-fav-card__title" style={{ marginTop: 12 }} to={`/documents/${document.id}`}>
                      {document.title}
                    </Link>
                    {document.subjectName && (
                      <p className="pl-doc-card__meta" style={{ marginTop: 4 }}>{document.subjectName}</p>
                    )}
                    {document.description && (
                      <p className="pl-fav-card__desc">{document.description}</p>
                    )}
                  </div>

                  <div>
                    <div className="pl-fav-card__meta" style={{ marginBottom: 12 }}>
                      <span>{document.author}</span>
                      <span className="pl-metrics" style={{ gap: 10, fontSize: 12 }}>
                        <span><FavIcon name="star" size={13} filled /> {formatDocumentNumber(document.averageRating)}/5</span>
                        <span><FavIcon name="download" size={13} /> {formatDocumentNumber(document.downloads)} lượt tải</span>
                      </span>
                    </div>
                    <div className="pl-fav-card__actions">
                      <Link className="pl-btn" to={`/documents/${document.id}`}>Xem chi tiết</Link>
                      <button
                        type="button"
                        className="pl-btn pl-btn--primary"
                        disabled={Boolean(busy)}
                        onClick={() => act(document.id, () => downloadPublishedDocument(document.id, document.fileName, document))}
                      >
                        <FavIcon name="download" size={15} /> Tải xuống
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </section>
          ) : (
            <div className="pl-empty">
              <FavIcon name="bookmark" size={28} />
              <strong>{query ? 'Không tìm thấy tài liệu yêu thích phù hợp' : 'Bạn chưa lưu tài liệu nào'}</strong>
              <p>
                {query
                  ? 'Thử tìm với từ khóa khác hoặc xóa bộ lọc tìm kiếm.'
                  : 'Nhấn nút Yêu thích trên bất kỳ tài liệu nào trong kho học liệu để lưu vào đây.'}
              </p>
              <Link className="pl-btn pl-btn--primary" to="/explore">Khám phá kho tài liệu</Link>
            </div>
          )}
          <DocumentPagination
            page={page}
            hasNext={data.hasNext}
            busy={Boolean(busy)}
            onChange={(nextPage) => {
              setActionError('')
              setData(null)
              setPage(nextPage)
            }}
          />
        </>
      )}
    </PersonalLibraryLayout>
  )
}
