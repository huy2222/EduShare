import { useEffect, useRef, useState } from 'react'
import { apiPostForm, apiPostJson } from '../services/apiClient'
import { getAcademicCatalog } from '../services/academicApi'
import { documentTypeOptions, getAcademicYearOptions } from '../services/documentDisplay'
import UserAvatar from './UserAvatar'

function ComposerIcon({ name, size = 18 }) {
  const paths = {
    image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
    paperclip: <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
    question: <><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 1 1 5.83 1c0 2-3 2-3 4M12 18h.01" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
    globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 0 20M12 2a15.3 15.3 0 0 0 0 20" /></>,
    close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6" /></>,
    collapse: <path d="m18 15-6-6-6 6" />,
    expand: <path d="m6 9 6 6 6-6" />,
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

function formatFileSize(size) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function createDocumentCard() {
  return {
    id: typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `document-${Date.now()}-${Math.random()}`,
    file: null,
    documentId: '',
    title: '',
    faculty: '',
    major: '',
    subject: '',
    academicYear: '',
    semester: '',
    type: '',
    collapsed: false,
  }
}

export async function submitFeedPost({ content, question, visibility, images = [], documents = [] }) {
  const uploadedImages = []
  for (const image of images) {
    if (image.uploadReference) {
      uploadedImages.push({ uploadReference: image.uploadReference, displayOrder: uploadedImages.length })
      continue
    }
    const formData = new FormData()
    formData.append('file', image.file)
    const response = await apiPostForm('/posts/images/upload', formData)
    uploadedImages.push({ uploadReference: response.result.uploadReference, displayOrder: uploadedImages.length })
  }

  const documentIds = []
  for (const document of documents) {
    if (document.documentId) {
      documentIds.push(document.documentId)
      continue
    }
    if (!document.file || !document.title || !document.faculty || !document.major || !document.subject || !document.academicYear || !document.semester || !document.type) {
      throw new Error('Vui lòng điền đủ thông tin học thuật cho từng tài liệu.')
    }
    const metadata = new Blob([JSON.stringify({
      title: document.title,
      documentType: document.type,
      semester: document.semester,
      academicYear: document.academicYear,
      facultyId: document.faculty,
      majorId: document.major,
      subjectId: document.subject,
    })], { type: 'application/json' })
    const formData = new FormData()
    formData.append('metadata', metadata)
    formData.append('file', document.file)
    const response = await apiPostForm('/documents/upload', formData)
    documentIds.push(response.result.id)
  }

  const attachedDocuments = documentIds.map((documentId, index) => ({ documentId, displayOrder: index }))
  const visibilityValue = {
    'Công khai sinh viên': 'PUBLIC',
    'Chỉ bạn bè': 'FRIENDS',
    'Chỉ người theo dõi': 'FOLLOWERS',
    'Chỉ mình tôi': 'PRIVATE',
  }[visibility] || 'PUBLIC'

  try {
    await apiPostJson('/posts', {
      content: (content || question || '').trim() || null,
      visibility: visibilityValue,
      images: uploadedImages,
      documents: attachedDocuments,
    })
  } catch (error) {
    error.uploadedImages = Object.fromEntries(uploadedImages.map((image, index) => [images[index]?.id, image.uploadReference]))
    throw error
  }

  return visibilityValue
}

export function FeedComposerBox({ userName, userAvatarUrl, onOpen }) {
  return (
    <section className="feed-composer">
      <div className="feed-composer__entry">
        <UserAvatar name={userName} avatarUrl={userAvatarUrl} />
        <button className="feed-composer__prompt" onClick={() => onOpen('base')} type="button">
          {userName}, bạn đang thắc mắc hay muốn chia sẻ tài liệu gì?
        </button>
      </div>
      <div className="feed-composer__actions">
        <button onClick={() => onOpen('images')} type="button">
          <span className="feed-action-icon feed-action-icon--green"><ComposerIcon name="image" /></span> Ảnh / Video
        </button>
        <button onClick={() => onOpen('documents')} type="button">
          <span className="feed-action-icon feed-action-icon--blue"><ComposerIcon name="paperclip" /></span> Đính kèm tài liệu
        </button>
        <button onClick={() => onOpen('question')} type="button">
          <span className="feed-action-icon feed-action-icon--orange"><ComposerIcon name="question" /></span> Đặt câu hỏi Q&amp;A
        </button>
      </div>
    </section>
  )
}

export default function PostComposerModal({ mode, userName, userAvatarUrl = '', onClose, onSubmit }) {
  const previewUrls = useRef(new Set())
  const [content, setContent] = useState('')
  const [visibility, setVisibility] = useState('Công khai sinh viên')
  const [sections, setSections] = useState({ images: false, question: false })
  const [collapsed, setCollapsed] = useState({ images: false, question: false })
  const [images, setImages] = useState([])
  const [documentCards, setDocumentCards] = useState([])
  const [question, setQuestion] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [uploadedImageRefs, setUploadedImageRefs] = useState({})
  const [academicCatalog, setAcademicCatalog] = useState([])
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [catalogError, setCatalogError] = useState('')

  useEffect(() => {
    if (!mode) return undefined
    setContent('')
    setVisibility('Công khai sinh viên')
    setSections({ images: mode === 'images', question: mode === 'question' })
    setCollapsed({ images: false, question: false })
    setImages([])
    setDocumentCards(mode === 'documents' ? [createDocumentCard()] : [])
    setQuestion('')
    setIsSubmitting(false)
    setSubmitError('')
    setUploadedImageRefs({})
    setAcademicCatalog([])
    setCatalogLoading(true)
    setCatalogError('')
    const urls = previewUrls.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      urls.forEach((url) => URL.revokeObjectURL?.(url))
      urls.clear()
    }
  }, [mode, onClose])

  useEffect(() => {
    if (!mode) return undefined
    let active = true
    getAcademicCatalog().then((response) => {
      if (!active) return
      const nextCatalog = Array.isArray(response.result) ? response.result : []
      setAcademicCatalog(nextCatalog)
      if (!nextCatalog.length) setCatalogError('Danh mục khoa/ngành hiện chưa có dữ liệu.')
    }).catch((error) => {
      if (active) setCatalogError(error.message || 'Không thể tải danh mục khoa/ngành.')
    }).finally(() => {
      if (active) setCatalogLoading(false)
    })
    return () => { active = false }
  }, [mode])

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL?.(url))
    previewUrls.current.clear()
  }, [])

  if (!mode) return null

  const addImages = (event) => {
    const selected = Array.from(event.target.files || [])
    const next = selected.map((file) => {
      const url = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
      if (url) previewUrls.current.add(url)
      return {
        file,
        url,
        id: typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${file.name}-${file.lastModified}-${Math.random()}`,
      }
    })
    setImages((items) => [...items, ...next])
    event.target.value = ''
  }

  const removeImage = (id) => setImages((items) => items.filter((item) => {
    if (item.id !== id) return true
    if (item.url) {
      URL.revokeObjectURL?.(item.url)
      previewUrls.current.delete(item.url)
    }
    return false
  }))

  const updateDocumentCard = (id, changes) => setDocumentCards((cards) => cards.map((card) => (
    card.id === id ? { ...card, ...changes } : card
  )))
  const addDocumentCard = () => setDocumentCards((cards) => [...cards, createDocumentCard()])
  const removeDocumentCard = (id) => setDocumentCards((cards) => cards.filter((card) => card.id !== id))
  const chooseDocument = (id, event) => {
    const [file] = Array.from(event.target.files || [])
    if (file) updateDocumentCard(id, { file })
    event.target.value = ''
  }

  const attachedDocuments = documentCards.filter((card) => card.file)
  const facultyOptions = academicCatalog
  const catalogReadyForDocuments = !attachedDocuments.length || (!catalogLoading && !catalogError && facultyOptions.length > 0)
  const canSubmit = Boolean(content.trim() || question.trim() || images.length || attachedDocuments.length)

  const submit = async (event) => {
    event.preventDefault()
    if (!canSubmit || isSubmitting) return
    setIsSubmitting(true)
    setSubmitError('')
    try {
      if (attachedDocuments.length && !catalogReadyForDocuments) {
        throw new Error(catalogError || 'Đang tải danh mục khoa/ngành. Vui lòng thử lại sau.')
      }
      await onSubmit({
        content: content.trim(),
        question: question.trim(),
        visibility,
        images: images.map((image) => ({ ...image, uploadReference: uploadedImageRefs[image.id] })),
        documents: attachedDocuments.map((document) => {
          const details = { ...document }
          delete details.collapsed
          return { ...details, fileName: document.file.name }
        }),
      })
      onClose()
    } catch (error) {
      if (error?.uploadedImages) {
        setUploadedImageRefs((current) => ({ ...current, ...error.uploadedImages }))
      }
      setSubmitError(error?.message || 'Không thể gửi bài viết. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const revealSection = (name) => setSections((current) => ({ ...current, [name]: true }))
  const toggleSection = (name) => setCollapsed((current) => ({ ...current, [name]: !current[name] }))
  const removeSection = (name) => {
    if (name === 'images') {
      images.forEach((item) => {
        if (item.url) {
          URL.revokeObjectURL?.(item.url)
          previewUrls.current.delete(item.url)
        }
      })
      setImages([])
    }
    if (name === 'question') setQuestion('')
    setSections((current) => ({ ...current, [name]: false }))
    setCollapsed((current) => ({ ...current, [name]: false }))
  }

  const SectionControls = ({ name, label, addControl }) => (
    <div className="post-composer-section-actions">
      {!collapsed[name] && addControl}
      <button
        aria-label={collapsed[name] ? `Mở rộng ${label}` : `Thu gọn ${label}`}
        onClick={() => toggleSection(name)}
        type="button"
      >
        <ComposerIcon name={collapsed[name] ? 'expand' : 'collapse'} size={17} />
      </button>
      <button
        aria-label={`Xóa ${label}`}
        className="is-remove"
        onClick={() => removeSection(name)}
        type="button"
      >
        <ComposerIcon name="trash" size={16} />
      </button>
    </div>
  )

  return (
    <div className="post-composer-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section aria-labelledby="post-composer-title" aria-modal="true" className="post-composer-modal" role="dialog">
        <header className="post-composer-modal__header">
          <h2 id="post-composer-title">Tạo bài viết</h2>
          <button aria-label="Đóng cửa sổ tạo bài viết" onClick={onClose} type="button">
            <ComposerIcon name="close" size={20} />
          </button>
        </header>
        <form onSubmit={submit}>
          <div className="post-composer-modal__body">
            <div className="post-composer-author">
              <UserAvatar name={userName} avatarUrl={userAvatarUrl} />
              <div>
                <strong>{userName}</strong>
                <label>
                  <span className="sr-only">Quyền riêng tư bài viết</span>
                  <ComposerIcon name="globe" size={12} />
                  <select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
                    <option>Công khai sinh viên</option>
                    <option>Chỉ bạn bè</option>
                    <option>Chỉ mình tôi</option>
                  </select>
                </label>
              </div>
            </div>
            <label className="post-composer-content">
              <span className="sr-only">Nội dung bài viết</span>
              <textarea
                autoFocus
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder="Bạn đang thắc mắc hay muốn chia sẻ tài liệu gì?"
                rows="4"
              />
            </label>

            {sections.images && (
              <section className={`post-composer-attachment${collapsed.images ? ' is-collapsed' : ''}`} aria-labelledby="images-title">
                <header>
                  <div>
                    <ComposerIcon name="image" size={18} />
                    <strong id="images-title">Ảnh / Video {images.length > 0 && `(${images.length})`}</strong>
                  </div>
                  <SectionControls
                    name="images"
                    label="mục ảnh và video"
                    addControl={(
                      <label className="post-composer-add">
                        <ComposerIcon name="plus" size={15} /> Thêm ảnh
                        <input accept="image/*" aria-label="Thêm nhiều ảnh" multiple onChange={addImages} type="file" />
                      </label>
                    )}
                  />
                </header>
                {!collapsed.images && (
                  images.length === 0 ? (
                    <label className="post-composer-dropzone">
                      <span><ComposerIcon name="image" size={24} /></span>
                      <strong>Thêm ảnh vào bài viết</strong>
                      <small>Bạn có thể chọn nhiều ảnh cùng lúc</small>
                      <input accept="image/*" aria-label="Chọn nhiều ảnh" multiple onChange={addImages} type="file" />
                    </label>
                  ) : (
                    <div className={`post-composer-images post-composer-images--${Math.min(images.length, 4)}`}>
                      {images.map((item) => (
                        <figure key={item.id}>
                          {item.url ? <img alt={item.file.name} src={item.url} /> : <span><ComposerIcon name="image" size={24} />{item.file.name}</span>}
                          <button aria-label={`Xóa ảnh ${item.file.name}`} onClick={() => removeImage(item.id)} type="button">
                            <ComposerIcon name="close" size={15} />
                          </button>
                        </figure>
                      ))}
                    </div>
                  )
                )}
              </section>
            )}

            {documentCards.map((card, index) => (
              <section
                className={`post-composer-attachment post-composer-document-card${card.collapsed ? ' is-collapsed' : ''}`}
                aria-labelledby={`document-title-${card.id}`}
                key={card.id}
              >
                <header>
                  <div>
                    <ComposerIcon name="paperclip" size={18} />
                    <span>
                      <strong id={`document-title-${card.id}`}>Tài liệu {index + 1}</strong>
                      {card.file && <small>{card.file.name}</small>}
                    </span>
                  </div>
                  <div className="post-composer-section-actions">
                    <button
                      aria-label={card.collapsed ? `Mở rộng tài liệu ${index + 1}` : `Thu gọn tài liệu ${index + 1}`}
                      onClick={() => updateDocumentCard(card.id, { collapsed: !card.collapsed })}
                      type="button"
                    >
                      <ComposerIcon name={card.collapsed ? 'expand' : 'collapse'} size={17} />
                    </button>
                    <button
                      aria-label={`Xóa thẻ tài liệu ${index + 1}`}
                      className="is-remove"
                      onClick={() => removeDocumentCard(card.id)}
                      type="button"
                    >
                      <ComposerIcon name="trash" size={16} />
                    </button>
                  </div>
                </header>
                {!card.collapsed && (
                  !card.file ? (
                    <label className="post-composer-dropzone">
                      <span><ComposerIcon name="file" size={24} /></span>
                      <strong>Chọn một tài liệu cho thẻ này</strong>
                      <small>PDF, Word, PowerPoint, Excel hoặc tệp nén</small>
                      <input
                        accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.txt"
                        aria-label={`Chọn tài liệu cho thẻ ${index + 1}`}
                        onChange={(event) => chooseDocument(card.id, event)}
                        type="file"
                      />
                    </label>
                  ) : (
                    <>
                      <div className="post-composer-files">
                        <div>
                          <span><ComposerIcon name="file" size={19} /></span>
                          <p><strong>{card.file.name}</strong><small>{formatFileSize(card.file.size)}</small></p>
                          <label className="post-composer-change-file">
                            Đổi tệp
                            <input
                              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.txt"
                              aria-label={`Đổi tài liệu cho thẻ ${index + 1}`}
                              onChange={(event) => chooseDocument(card.id, event)}
                              type="file"
                            />
                          </label>
                          <button aria-label={`Xóa tệp ${card.file.name}`} onClick={() => updateDocumentCard(card.id, { file: null })} type="button">
                            <ComposerIcon name="trash" size={16} />
                          </button>
                        </div>
                      </div>
                      <div className="post-composer-metadata">
                        <label className="post-composer-field post-composer-field--wide">
                          <span>Tiêu đề tài liệu trong thư viện</span>
                          <input
                            value={card.title}
                            onChange={(event) => updateDocumentCard(card.id, { title: event.target.value })}
                            placeholder="Nhập tiêu đề tài liệu"
                          />
                        </label>
                        <label className="post-composer-field">
                          <span>Khoa phụ trách</span>
                          <select
                            disabled={catalogLoading || Boolean(catalogError)}
                            value={card.faculty}
                            onChange={(event) => updateDocumentCard(card.id, { faculty: event.target.value, major: '', subject: '' })}
                          >
                            <option value="">{catalogLoading ? 'Đang tải khoa…' : 'Chọn khoa'}</option>
                            {facultyOptions.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
                          </select>
                        </label>
                        <label className="post-composer-field">
                          <span>Ngành học</span>
                          <select
                            disabled={!card.faculty || catalogLoading || Boolean(catalogError)}
                            value={card.major}
                            onChange={(event) => updateDocumentCard(card.id, { major: event.target.value, subject: '' })}
                          >
                            <option value="">Chọn ngành</option>
                            {(facultyOptions.find((faculty) => String(faculty.id) === String(card.faculty))?.majors || [])
                              .map((major) => <option key={major.id} value={major.id}>{major.name}</option>)}
                          </select>
                        </label>
                        <label className="post-composer-field">
                          <span>Môn học</span>
                          <select
                            disabled={!card.major || catalogLoading || Boolean(catalogError)}
                            value={card.subject}
                            onChange={(event) => updateDocumentCard(card.id, { subject: event.target.value })}
                          >
                            <option value="">Chọn môn học</option>
                            {(facultyOptions.find((faculty) => String(faculty.id) === String(card.faculty))?.majors || [])
                              .find((major) => String(major.id) === String(card.major))?.subjects
                              ?.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} - {subject.name}</option>)}
                          </select>
                        </label>
                        <label className="post-composer-field">
                          <span>Năm học</span>
                          <select value={card.academicYear} onChange={(event) => updateDocumentCard(card.id, { academicYear: event.target.value })}>
                            <option disabled value="">Chọn năm học</option>
                            {getAcademicYearOptions().map((year) => <option key={year} value={year}>{year.replace('-', '–')}</option>)}
                          </select>
                        </label>
                        <label className="post-composer-field">
                          <span>Học kỳ</span>
                          <select value={card.semester} onChange={(event) => updateDocumentCard(card.id, { semester: event.target.value })}>
                            <option disabled value="">Chọn học kỳ</option>
                            <option value="FIRST">Học kỳ 1</option>
                            <option value="SECOND">Học kỳ 2</option>
                            <option value="SUMMER">Học kỳ hè</option>
                          </select>
                        </label>
                        <label className="post-composer-field">
                          <span>Loại tài liệu</span>
                          <select value={card.type} onChange={(event) => updateDocumentCard(card.id, { type: event.target.value })}>
                            <option disabled value="">Chọn loại tài liệu</option>
                            {documentTypeOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                          </select>
                        </label>
                      </div>
                    </>
                  )
                )}
              </section>
            ))}

            {sections.question && (
              <section className={`post-composer-question${collapsed.question ? ' is-collapsed' : ''}`} aria-labelledby="question-title">
                <header>
                  <div><ComposerIcon name="question" size={19} /><strong id="question-title">Đặt câu hỏi Q&amp;A</strong></div>
                  <SectionControls name="question" label="mục câu hỏi" />
                </header>
                {!collapsed.question && (
                  <>
                    <label>
                      <span>Câu hỏi của bạn</span>
                      <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Nhập câu hỏi ngắn gọn, rõ ràng" />
                    </label>
                    <p>Phần nội dung phía trên có thể dùng để mô tả chi tiết vấn đề hoặc những gì bạn đã thử.</p>
                  </>
                )}
              </section>
            )}
          </div>

          <div className="post-composer-toolbar">
            <strong>Thêm vào bài viết</strong>
            <div>
              <button className={sections.images ? 'is-active is-green' : 'is-green'} aria-label="Thêm ảnh hoặc video" onClick={() => revealSection('images')} type="button">
                <ComposerIcon name="image" size={19} />
              </button>
              <button className={documentCards.length ? 'is-active is-blue' : 'is-blue'} aria-label="Thêm thẻ tài liệu" onClick={addDocumentCard} type="button">
                <ComposerIcon name="file" size={19} />
              </button>
              <button className={sections.question ? 'is-active is-orange' : 'is-orange'} aria-label="Đặt câu hỏi Q&A" onClick={() => revealSection('question')} type="button">
                <ComposerIcon name="question" size={19} />
              </button>
            </div>
          </div>
          {catalogError && documentCards.some((card) => card.file) && (
            <p className="post-composer-submit-error" role="alert">{catalogError} Hãy đóng cửa sổ và mở lại để tải danh mục mới.</p>
          )}
          {submitError && <p className="post-composer-submit-error" role="alert">{submitError}</p>}
          <footer className="post-composer-modal__footer">
            <button disabled={!canSubmit || isSubmitting} type="submit">
              {isSubmitting ? 'Đang gửi…' : 'Đăng bài'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
