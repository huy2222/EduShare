import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import UserAvatar from './UserAvatar'
import { getAcademicCatalog } from '../services/academicApi'
import { uploadDocument } from '../services/documentApi'
import { documentTypeOptions, getAcademicYearOptions } from '../services/documentDisplay'
import {
  getMyPostDetail,
  submitMyPostForReview,
  updateMyPost,
  uploadPostImage,
} from '../services/postApi'

const MAX_EDIT_IMAGES = 8
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function EditIcon({ name, size = 18 }) {
  const paths = {
    close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
    globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 0 20M12 2a15.3 15.3 0 0 0 0 20" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    lock: <><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
    paperclip: <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
  }
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function makeTempId(prefix) {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}-${Math.random()}`
}

function formatFileSize(size) {
  if (!Number.isFinite(size)) return ''
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export default function PostEditModal({
  open = false,
  postId,
  currentUser = null,
  onClose,
  onSaved,
  onNotify,
}) {
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [content, setContent] = useState('')
  const [visibility, setVisibility] = useState('PUBLIC')
  const [images, setImages] = useState([])
  const [documents, setDocuments] = useState([])
  const [catalog, setCatalog] = useState([])
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [catalogError, setCatalogError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const previewUrls = useRef(new Set())

  const revokeAllPreviews = () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL?.(url))
    previewUrls.current.clear()
  }

  useEffect(() => () => revokeAllPreviews(), [])

  const loadPostDetail = async () => {
    if (!postId) return
    setLoading(true)
    setLoadError('')
    setError('')
    revokeAllPreviews()
    try {
      const response = await getMyPostDetail(postId)
      const data = response.result
      setDetail(data)
      setContent(data?.content || '')
      setVisibility(data?.visibility || 'PUBLIC')
      setImages((data?.images || []).map((image, index) => ({
        kind: 'existing',
        id: image.id,
        imageUrl: image.imageUrl,
        label: `Ảnh ${index + 1}`,
      })))
      setDocuments((data?.documents || []).map((doc) => ({ ...doc, kind: 'existing' })))
    } catch (err) {
      setLoadError(err.message || 'Không thể tải nội dung bài viết để chỉnh sửa.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open || !postId) return undefined
    let active = true
    loadPostDetail()
    setCatalogLoading(true)
    setCatalogError('')
    getAcademicCatalog()
      .then((res) => {
        if (!active) return
        const list = Array.isArray(res.result) ? res.result : []
        setCatalog(list)
        if (!list.length) setCatalogError('Danh mục khoa/ngành hiện chưa có dữ liệu.')
      })
      .catch((err) => {
        if (active) setCatalogError(err.message || 'Không thể tải danh mục khoa/ngành.')
      })
      .finally(() => {
        if (active) setCatalogLoading(false)
      })
    return () => { active = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, postId])

  useEffect(() => {
    if (!open) return undefined
    const handleKey = (event) => {
      if (event.key === 'Escape' && !saving) onClose?.()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, saving, onClose])

  if (!open) return null

  const userName = currentUser?.fullName || 'Thành viên EduShare'
  const userAvatarUrl = currentUser?.avatarUrl || null

  const makeNewImage = (file) => {
    const url = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
    if (url) previewUrls.current.add(url)
    return {
      kind: 'new',
      id: makeTempId('img'),
      file,
      imageUrl: url,
      label: file.name,
    }
  }

  const handleAddImages = (event) => {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''
    if (!selected.length) return
    setError('')
    const remaining = MAX_EDIT_IMAGES - images.length
    if (remaining <= 0) {
      setError(`Tối đa ${MAX_EDIT_IMAGES} ảnh cho mỗi bài viết.`)
      return
    }
    const valid = []
    for (const file of selected) {
      if (file.type && !ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
        setError('Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WEBP.')
        continue
      }
      if (file.size > 10 * 1024 * 1024) {
        setError('Mỗi ảnh phải có dung lượng tối đa 10 MB.')
        continue
      }
      valid.push(file)
    }
    const accepted = valid.slice(0, remaining)
    if (valid.length > remaining) {
      setError(`Chỉ có thể thêm tối đa ${MAX_EDIT_IMAGES} ảnh cho mỗi bài viết.`)
    }
    if (accepted.length) {
      setImages((prev) => [...prev, ...accepted.map(makeNewImage)])
    }
  }

  const handleRemoveImage = (imageId) => {
    setImages((prev) => prev.filter((img) => {
      if (img.id !== imageId) return true
      if (img.kind === 'new' && img.imageUrl) {
        URL.revokeObjectURL?.(img.imageUrl)
        previewUrls.current.delete(img.imageUrl)
      }
      return false
    }))
  }

  const handleAddDocument = () => {
    setDocuments((prev) => [...prev, {
      kind: 'new',
      id: makeTempId('doc'),
      file: null,
      title: '',
      description: '',
      documentType: 'LECTURE_NOTE',
      semester: 'FIRST',
      academicYear: getAcademicYearOptions()[0],
      facultyId: '',
      majorId: '',
      subjectId: '',
    }])
  }

  const updateDocument = (docId, patch) => {
    setDocuments((prev) => prev.map((doc) => (doc.id === docId ? { ...doc, ...patch } : doc)))
  }

  const handleRemoveDocument = (docId) => {
    setDocuments((prev) => prev.filter((doc) => doc.id !== docId))
  }

  const hasContent = Boolean(content.trim() || images.length > 0 || documents.length > 0)

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving || !hasContent) return
    setSaving(true)
    setError('')
    try {
      for (const doc of documents) {
        if (doc.kind === 'new' && (!doc.file || !doc.title?.trim() || !doc.facultyId || !doc.majorId || !doc.subjectId || !doc.documentType)) {
          throw new Error('Vui lòng chọn tệp và điền đủ thông tin cho từng tài liệu mới.')
        }
      }

      const imageRequests = []
      for (const image of images) {
        if (image.kind === 'existing') {
          imageRequests.push({ existingImageId: image.id, displayOrder: imageRequests.length })
        } else {
          const uploadRes = await uploadPostImage(image.file)
          imageRequests.push({ uploadReference: uploadRes.result.uploadReference, displayOrder: imageRequests.length })
        }
      }

      const documentRequests = []
      const seenDocIds = new Set()
      for (const doc of documents) {
        let documentId = doc.id
        if (doc.kind === 'new') {
          const uploadRes = await uploadDocument({
            title: doc.title.trim(),
            description: doc.description?.trim() || null,
            documentType: doc.documentType,
            semester: doc.semester || null,
            academicYear: doc.academicYear || null,
            facultyId: doc.facultyId,
            majorId: doc.majorId,
            subjectId: doc.subjectId,
          }, doc.file)
          documentId = uploadRes.result.id
        }
        if (!seenDocIds.has(documentId)) {
          seenDocIds.add(documentId)
          documentRequests.push({ documentId, displayOrder: documentRequests.length })
        }
      }

      const payload = {
        content: content.trim() || null,
        visibility,
        images: imageRequests,
        documents: documentRequests,
      }

      let result = await updateMyPost(postId, payload)
      if (visibility !== 'PRIVATE') {
        result = await submitMyPostForReview(postId)
      }

      const message = visibility === 'PRIVATE'
        ? 'Đã lưu bài viết ở chế độ riêng tư.'
        : detail?.postStatus === 'PUBLISHED'
          ? 'Đã lưu chỉnh sửa và gửi kiểm duyệt. Bản cũ vẫn hiển thị tới khi bản mới được duyệt.'
          : 'Đã cập nhật bài viết và gửi kiểm duyệt.'

      onNotify?.(message, false)
      onSaved?.({ postId, visibility, content: payload.content, result: result?.result })
      onClose?.()
    } catch (err) {
      setError(err.message || 'Không thể lưu chỉnh sửa bài viết.')
    } finally {
      setSaving(false)
    }
  }

  const audienceIcon = visibility === 'PRIVATE' ? 'lock' : visibility === 'FRIENDS' ? 'users' : 'globe'

  const modal = (
    <div
      className="post-composer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose?.()
      }}
    >
      <section
        className="post-composer-modal post-edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="post-edit-modal-title"
      >
        <header className="post-composer-modal__header">
          <h2 id="post-edit-modal-title">Chỉnh sửa bài viết</h2>
          <button
            type="button"
            aria-label="Đóng cửa sổ chỉnh sửa bài viết"
            disabled={saving}
            onClick={() => onClose?.()}
          >
            <EditIcon name="close" size={20} />
          </button>
        </header>

        {loading ? (
          <div className="post-edit-modal__state" role="status">
            Đang tải nội dung bài viết…
          </div>
        ) : loadError ? (
          <div className="post-edit-modal__state post-edit-modal__state--error" role="alert">
            <p>{loadError}</p>
            <div className="post-edit-modal__state-actions">
              <button type="button" className="social-btn social-btn--secondary" onClick={loadPostDetail}>
                Thử lại
              </button>
              <button type="button" className="social-btn social-btn--ghost" onClick={() => onClose?.()}>
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="post-composer-modal__body">
              <div className="post-composer-author">
                <UserAvatar name={userName} avatarUrl={userAvatarUrl} />
                <div>
                  <strong>{userName}</strong>
                  <label>
                    <span className="sr-only">Phạm vi hiển thị</span>
                    <EditIcon name={audienceIcon} size={12} />
                    <select
                      aria-label="Phạm vi hiển thị"
                      value={visibility}
                      onChange={(event) => setVisibility(event.target.value)}
                    >
                      <option value="PUBLIC">Công khai sinh viên</option>
                      <option value="FRIENDS">Chỉ bạn bè</option>
                      <option value="PRIVATE">Chỉ mình tôi</option>
                    </select>
                  </label>
                </div>
              </div>

              {detail?.rejectionReason && (
                <div className="post-edit-modal__banner" role="note">
                  <strong>Lý do từ chối trước đó</strong>
                  <p>{detail.rejectionReason}</p>
                </div>
              )}

              <label className="post-composer-content">
                <span className="sr-only">Nội dung bài viết</span>
                <textarea
                  autoFocus
                  maxLength={10000}
                  rows={5}
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  placeholder="Bạn đang thắc mắc hay muốn chia sẻ tài liệu gì?"
                />
              </label>

              {images.length > 0 && (
                <div className="post-edit-modal__section">
                  <div className="post-edit-modal__section-head">
                    <span><EditIcon name="image" size={16} /> Ảnh đính kèm ({images.length}/{MAX_EDIT_IMAGES})</span>
                  </div>
                  <div className="post-edit-modal__image-grid">
                    {images.map((image, index) => (
                      <div className="post-edit-modal__thumb" key={image.id}>
                        <img src={image.imageUrl} alt={image.label || `Ảnh ${index + 1}`} />
                        <button
                          type="button"
                          aria-label={`Gỡ ảnh ${index + 1}`}
                          onClick={() => handleRemoveImage(image.id)}
                        >
                          <EditIcon name="close" size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {documents.length > 0 && (
                <div className="post-edit-modal__section">
                  <div className="post-edit-modal__section-head">
                    <span><EditIcon name="paperclip" size={16} /> Tài liệu đính kèm ({documents.length})</span>
                  </div>
                  <div className="post-edit-modal__doc-list">
                    {documents.map((doc, index) => {
                      if (doc.kind === 'existing') {
                        return (
                          <div className="post-edit-modal__doc-chip" key={doc.id}>
                            <span className="post-edit-modal__doc-ext">
                              {String(doc.fileType || 'FILE').slice(0, 5)}
                            </span>
                            <div className="post-edit-modal__doc-info">
                              <strong>{doc.title || doc.fileName || 'Tài liệu học tập'}</strong>
                              <small>{doc.fileName || doc.subjectName || 'Tài liệu hiện tại'}</small>
                            </div>
                            <button
                              type="button"
                              aria-label={`Gỡ tài liệu ${doc.title || doc.fileName || index + 1}`}
                              onClick={() => handleRemoveDocument(doc.id)}
                            >
                              <EditIcon name="trash" size={15} />
                            </button>
                          </div>
                        )
                      }
                      const faculty = catalog.find((item) => String(item.id) === String(doc.facultyId))
                      const majors = faculty?.majors || []
                      const major = majors.find((item) => String(item.id) === String(doc.majorId))
                      const subjects = major?.subjects || []
                      return (
                        <div className="post-edit-modal__new-doc" key={doc.id}>
                          <div className="post-edit-modal__new-doc-head">
                            <strong><EditIcon name="file" size={15} /> Tài liệu mới {index + 1}</strong>
                            <button
                              type="button"
                              aria-label={`Xóa tài liệu mới ${index + 1}`}
                              onClick={() => handleRemoveDocument(doc.id)}
                            >
                              <EditIcon name="trash" size={15} />
                            </button>
                          </div>
                          <label className="post-edit-modal__file-btn">
                            <EditIcon name="plus" size={14} />
                            <span>
                              {doc.file
                                ? `${doc.file.name} (${formatFileSize(doc.file.size)})`
                                : 'Chọn tệp tài liệu (PDF, DOCX, PPTX, XLSX, TXT, ZIP)'}
                            </span>
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.txt"
                              onChange={(event) => {
                                const [file] = Array.from(event.target.files || [])
                                if (file) updateDocument(doc.id, { file })
                                event.target.value = ''
                              }}
                            />
                          </label>
                          <div className="post-composer-metadata">
                            <label className="post-composer-field post-composer-field--wide">
                              <span>Tiêu đề tài liệu</span>
                              <input
                                value={doc.title}
                                onChange={(event) => updateDocument(doc.id, { title: event.target.value })}
                                placeholder="Nhập tiêu đề tài liệu"
                              />
                            </label>
                            <label className="post-composer-field">
                              <span>Loại tài liệu</span>
                              <select
                                value={doc.documentType}
                                onChange={(event) => updateDocument(doc.id, { documentType: event.target.value })}
                              >
                                {documentTypeOptions.map(({ value, label }) => (
                                  <option key={value} value={value}>{label}</option>
                                ))}
                              </select>
                            </label>
                            <label className="post-composer-field">
                              <span>Khoa</span>
                              <select
                                disabled={catalogLoading || Boolean(catalogError)}
                                value={doc.facultyId}
                                onChange={(event) => updateDocument(doc.id, { facultyId: event.target.value, majorId: '', subjectId: '' })}
                              >
                                <option value="">{catalogLoading ? 'Đang tải…' : 'Chọn khoa'}</option>
                                {catalog.map((item) => (
                                  <option key={item.id} value={item.id}>{item.name}</option>
                                ))}
                              </select>
                            </label>
                            <label className="post-composer-field">
                              <span>Ngành</span>
                              <select
                                disabled={!doc.facultyId || Boolean(catalogError)}
                                value={doc.majorId}
                                onChange={(event) => updateDocument(doc.id, { majorId: event.target.value, subjectId: '' })}
                              >
                                <option value="">Chọn ngành</option>
                                {majors.map((item) => (
                                  <option key={item.id} value={item.id}>{item.name}</option>
                                ))}
                              </select>
                            </label>
                            <label className="post-composer-field">
                              <span>Môn học</span>
                              <select
                                disabled={!doc.majorId || Boolean(catalogError)}
                                value={doc.subjectId}
                                onChange={(event) => updateDocument(doc.id, { subjectId: event.target.value })}
                              >
                                <option value="">Chọn môn học</option>
                                {subjects.map((item) => (
                                  <option key={item.id} value={item.id}>{item.code} - {item.name}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                          {catalogError && (
                            <p className="post-edit-modal__inline-error" role="alert">{catalogError}</p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="post-edit-modal__toolbar">
                <span>Thêm vào bài viết của bạn</span>
                <div className="post-edit-modal__toolbar-actions">
                  <label className="post-edit-modal__tool" title="Thêm ảnh">
                    <EditIcon name="image" size={18} />
                    <span>Ảnh</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={images.length >= MAX_EDIT_IMAGES || saving}
                      onChange={handleAddImages}
                    />
                  </label>
                  <button
                    type="button"
                    className="post-edit-modal__tool"
                    disabled={saving}
                    onClick={handleAddDocument}
                  >
                    <EditIcon name="paperclip" size={18} />
                    <span>Tài liệu</span>
                  </button>
                </div>
              </div>

              {error && <p className="post-edit-modal__error" role="alert">{error}</p>}

              <p className="post-edit-modal__hint">
                {visibility === 'PRIVATE'
                  ? 'Bài viết riêng tư được lưu ngay và ẩn khỏi bảng tin.'
                  : 'Khi lưu, phiên bản chỉnh sửa sẽ được gửi kiểm duyệt lại.'}
              </p>
            </div>

            <footer className="post-edit-modal__footer">
              <button
                type="button"
                className="social-btn social-btn--secondary"
                disabled={saving}
                onClick={() => onClose?.()}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="social-btn social-btn--primary"
                disabled={!hasContent || saving}
              >
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal
}
