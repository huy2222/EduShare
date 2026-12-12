import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import { apiPostForm, apiPostJson } from '../services/apiClient'
import { getAcademicCatalog } from '../services/academicApi'
import { getFeedPosts, getMyFeedPosts, getPublicPost, getPostComments, createPostComment } from '../services/postApi'
import { documentTypeOptions, getAcademicYearOptions } from '../services/documentDisplay'
import PortalFooter from '../components/PortalFooter'
import Toast, { useToast } from '../components/Toast'
import ReportModal from '../components/ReportModal'
import '../styles/feed.css'

function Icon({ name, size = 18 }) {
  const filledIcons = new Set(['likeFilled', 'bookmarkFilled'])
  const paths = {
    feed: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 8h4M7 12h10M7 16h7" /></>,
    post: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h5M8 17h8" /></>,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
    bookmark: <path d="M6 3h12v18l-6-4-6 4Z" />,
    bookmarkFilled: <path d="M6 3h12v18l-6-4-6 4V3Z" />,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
    paperclip: <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
    question: <><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 1 1 5.83 1c0 2-3 2-3 4M12 18h.01" /></>,
    globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 0 20M12 2a15.3 15.3 0 0 0 0 20" /></>,
    more: <><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>,
    like: <path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z" />,
    likeFilled: <path d="M7 10v12H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3Zm2 12V10l3.7-7.4A1.5 1.5 0 0 1 15.5 3.3L14.5 9h5.3a2.2 2.2 0 0 1 2.1 2.8l-2.1 8A2.2 2.2 0 0 1 17.7 22H9Z" />,
    comment: <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" />,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.59 13.51 6.83 3.98M15.41 6.51 8.59 10.49" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    download: <><path d="M12 3v12M7 10l5 5 5-5" /><path d="M5 21h14" /></>,
    fire: <path d="M12 22c4.4 0 8-3.4 8-7.8 0-3.1-1.7-5.9-4.7-8.5.1 2.2-1 3.8-2.5 4.5.2-3.7-2-6.4-5.2-8.2.2 3.6-3.6 6.2-3.6 11.9C4 18.4 7.6 22 12 22Z" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    chevronLeft: <path d="m15 18-6-6 6-6" />,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6" /></>,
    collapse: <path d="m18 15-6-6-6 6" />,
    expand: <path d="m6 9 6 6 6-6" />,
    flag: <><path d="M4 21V4" /><path d="M4 4h12l-1.5 4L16 12H4" /></>,
  }
  const isFilled = filledIcons.has(name)
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={isFilled ? 'currentColor' : 'none'}
      stroke={isFilled ? 'none' : 'currentColor'}
      strokeWidth={isFilled ? undefined : '2'}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function getInitials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'A'
  if (words.length === 1) return words[0].slice(0, 1).toUpperCase()
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
}

const AVATAR_TONES = ['fb-blue', 'fb-indigo', 'fb-teal', 'fb-emerald', 'fb-amber', 'fb-rose']

function getAvatarTone(name) {
  const text = String(name || '').trim()
  if (!text) return 'fb-blue'
  let sum = 0
  for (let index = 0; index < text.length; index += 1) {
    sum += text.charCodeAt(index)
  }
  return AVATAR_TONES[sum % AVATAR_TONES.length]
}

function Avatar({ initials, tone = 'fb-blue', online = false, size = 'normal' }) {
  return (
    <span className={`feed-avatar feed-avatar--${tone} feed-avatar--${size}`}>
      <span className="feed-avatar__text">{initials}</span>
      {online && <i className="feed-avatar__status" aria-label="Đang trực tuyến" />}
    </span>
  )
}

function LeftSidebar({ userName, userSubtitle, activeView }) {
  const isMyPosts = activeView === 'mine'
  return <aside className="feed-sidebar feed-sidebar--left" aria-label="Điều hướng bảng tin">
    <Link className="feed-profile-card" to="/profile">
      <Avatar initials={getInitials(userName)} tone={getAvatarTone(userName)} online />
      <div className="feed-profile-card__info">
        <strong>{userName}</strong>
        <span className="feed-profile-card__sub">{userSubtitle}</span>
      </div>
    </Link>
    <nav className="feed-side-nav">
      <Link className={!isMyPosts ? 'is-active' : ''} aria-current={!isMyPosts ? 'page' : undefined} to="/feed"><span className="feed-nav-icon feed-nav-icon--blue"><Icon name="feed" size={17} /></span> Bảng tin chung</Link>
      <Link className={isMyPosts ? 'is-active' : ''} aria-current={isMyPosts ? 'page' : undefined} to="/feed?view=mine"><span className="feed-nav-icon feed-nav-icon--sky"><Icon name="post" size={17} /></span> Bài viết của tôi</Link>
      <Link to="/subjects"><span className="feed-nav-icon feed-nav-icon--teal"><Icon name="book" size={17} /></span> Danh mục môn học</Link>
      <Link to="/my-documents"><span className="feed-nav-icon feed-nav-icon--orange"><Icon name="file" size={17} /></span> Tài liệu của tôi</Link>
      <Link to="/favorites"><span className="feed-nav-icon feed-nav-icon--purple"><Icon name="bookmark" size={17} /></span> Tài liệu yêu thích</Link>
      <Link to="/my-posts"><span className="feed-nav-icon feed-nav-icon--green"><Icon name="users" size={17} /></span> Quản lý bài viết</Link>
    </nav>
    <section className="feed-subjects-card">
      <header><strong>Lối tắt của bạn</strong><Link to="/explore">Tất cả</Link></header>
      <div>
        <Link to="/upload">
          <span className="feed-subject-icon feed-subject-icon--blue"><Icon name="plus" size={16} /></span>
          <span><b>Tải tài liệu mới</b><small>Chia sẻ giáo trình, đề thi</small></span>
        </Link>
        <Link to="/subjects?followed=true">
          <span className="feed-subject-icon feed-subject-icon--green"><Icon name="bookmark" size={16} /></span>
          <span><b>Môn đang theo dõi</b><small>Cập nhật tài liệu theo môn</small></span>
        </Link>
        <Link to="/downloads">
          <span className="feed-subject-icon feed-subject-icon--orange"><Icon name="download" size={16} /></span>
          <span><b>Lịch sử tải xuống</b><small>Xem lại tệp đã tải</small></span>
        </Link>
      </div>
    </section>
  </aside>
}

function Composer({ userName, onOpen }) {
  return <section className="feed-composer">
    <div className="feed-composer__entry">
      <Avatar initials={getInitials(userName)} tone={getAvatarTone(userName)} />
      <button className="feed-composer__prompt" onClick={() => onOpen('base')} type="button">{userName}, bạn đang thắc mắc hay muốn chia sẻ tài liệu gì?</button>
    </div>
    <div className="feed-composer__actions">
      <button onClick={() => onOpen('images')} type="button"><span className="feed-action-icon feed-action-icon--green"><Icon name="image" /></span> Ảnh / Video</button>
      <button onClick={() => onOpen('documents')} type="button"><span className="feed-action-icon feed-action-icon--blue"><Icon name="paperclip" /></span> Đính kèm tài liệu</button>
      <button onClick={() => onOpen('question')} type="button"><span className="feed-action-icon feed-action-icon--orange"><Icon name="question" /></span> Đặt câu hỏi Q&amp;A</button>
    </div>
  </section>
}

function formatFileSize(size) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function getDocumentType(document) {
  const rawType = document.fileType || document.fileName?.split('.').pop() || 'FILE'
  return String(rawType).replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 5) || 'FILE'
}

function formatPostTime(value) {
  if (!value) return 'Vừa đăng'
  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp)) return 'Vừa đăng'
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000))
  if (minutes < 1) return 'Vừa đăng'
  if (minutes < 60) return `${minutes} phút trước`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.floor(hours / 24)
  return days < 7 ? `${days} ngày trước` : new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(timestamp)
}

function createDocumentCard() {
  return {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `document-${Date.now()}-${Math.random()}`,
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

function PostComposerModal({ mode, userName, onClose, onSubmit }) {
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
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previewUrls.current.forEach((url) => URL.revokeObjectURL?.(url))
      previewUrls.current.clear()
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
      return { file, url, id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${file.name}-${file.lastModified}-${Math.random()}` }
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

  const updateDocumentCard = (id, changes) => setDocumentCards((cards) => cards.map((card) => card.id === id ? { ...card, ...changes } : card))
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
        documents: attachedDocuments.map(({ file, collapsed: isCollapsed, ...details }) => ({ ...details, file, fileName: file.name })),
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

  const SectionControls = ({ name, label, addControl }) => <div className="post-composer-section-actions">
    {!collapsed[name] && addControl}
    <button aria-label={collapsed[name] ? `Mở rộng ${label}` : `Thu gọn ${label}`} onClick={() => toggleSection(name)} type="button"><Icon name={collapsed[name] ? 'expand' : 'collapse'} size={17} /></button>
    <button aria-label={`Xóa ${label}`} className="is-remove" onClick={() => removeSection(name)} type="button"><Icon name="trash" size={16} /></button>
  </div>

  return <div className="post-composer-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section aria-labelledby="post-composer-title" aria-modal="true" className="post-composer-modal" role="dialog">
      <header className="post-composer-modal__header">
        <h2 id="post-composer-title">Tạo bài viết</h2>
        <button aria-label="Đóng cửa sổ tạo bài viết" onClick={onClose} type="button"><Icon name="close" size={20} /></button>
      </header>
      <form onSubmit={submit}>
        <div className="post-composer-modal__body">
          <div className="post-composer-author">
            <Avatar initials={getInitials(userName)} tone={getAvatarTone(userName)} />
            <div><strong>{userName}</strong><label><span className="sr-only">Quyền riêng tư bài viết</span><Icon name="globe" size={12} /><select value={visibility} onChange={(event) => setVisibility(event.target.value)}><option>Công khai sinh viên</option><option>Chỉ người theo dõi</option><option>Chỉ mình tôi</option></select></label></div>
          </div>
          <label className="post-composer-content"><span className="sr-only">Nội dung bài viết</span><textarea autoFocus value={content} onChange={(event) => setContent(event.target.value)} placeholder="Bạn đang thắc mắc hay muốn chia sẻ tài liệu gì?" rows="4" /></label>

          {sections.images && <section className={`post-composer-attachment${collapsed.images ? ' is-collapsed' : ''}`} aria-labelledby="images-title">
            <header><div><Icon name="image" size={18} /><strong id="images-title">Ảnh / Video {images.length > 0 && `(${images.length})`}</strong></div><SectionControls name="images" label="mục ảnh và video" addControl={<label className="post-composer-add"><Icon name="plus" size={15} /> Thêm ảnh<input accept="image/*" aria-label="Thêm nhiều ảnh" multiple onChange={addImages} type="file" /></label>} /></header>
            {!collapsed.images && (images.length === 0 ? <label className="post-composer-dropzone"><span><Icon name="image" size={24} /></span><strong>Thêm ảnh vào bài viết</strong><small>Bạn có thể chọn nhiều ảnh cùng lúc</small><input accept="image/*" aria-label="Chọn nhiều ảnh" multiple onChange={addImages} type="file" /></label> : <div className={`post-composer-images post-composer-images--${Math.min(images.length, 4)}`}>{images.map((item) => <figure key={item.id}>{item.url ? <img alt={item.file.name} src={item.url} /> : <span><Icon name="image" size={24} />{item.file.name}</span>}<button aria-label={`Xóa ảnh ${item.file.name}`} onClick={() => removeImage(item.id)} type="button"><Icon name="close" size={15} /></button></figure>)}</div>)}
          </section>}

          {documentCards.map((card, index) => <section className={`post-composer-attachment post-composer-document-card${card.collapsed ? ' is-collapsed' : ''}`} aria-labelledby={`document-title-${card.id}`} key={card.id}>
            <header>
              <div><Icon name="paperclip" size={18} /><span><strong id={`document-title-${card.id}`}>Tài liệu {index + 1}</strong>{card.file && <small>{card.file.name}</small>}</span></div>
              <div className="post-composer-section-actions">
                <button aria-label={card.collapsed ? `Mở rộng tài liệu ${index + 1}` : `Thu gọn tài liệu ${index + 1}`} onClick={() => updateDocumentCard(card.id, { collapsed: !card.collapsed })} type="button"><Icon name={card.collapsed ? 'expand' : 'collapse'} size={17} /></button>
                <button aria-label={`Xóa thẻ tài liệu ${index + 1}`} className="is-remove" onClick={() => removeDocumentCard(card.id)} type="button"><Icon name="trash" size={16} /></button>
              </div>
            </header>
            {!card.collapsed && <>
              {!card.file ? <label className="post-composer-dropzone"><span><Icon name="file" size={24} /></span><strong>Chọn một tài liệu cho thẻ này</strong><small>PDF, Word, PowerPoint, Excel hoặc tệp nén</small><input accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.txt" aria-label={`Chọn tài liệu cho thẻ ${index + 1}`} onChange={(event) => chooseDocument(card.id, event)} type="file" /></label> : <>
                <div className="post-composer-files"><div><span><Icon name="file" size={19} /></span><p><strong>{card.file.name}</strong><small>{formatFileSize(card.file.size)}</small></p><label className="post-composer-change-file">Đổi tệp<input accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.txt" aria-label={`Đổi tài liệu cho thẻ ${index + 1}`} onChange={(event) => chooseDocument(card.id, event)} type="file" /></label><button aria-label={`Xóa tệp ${card.file.name}`} onClick={() => updateDocumentCard(card.id, { file: null })} type="button"><Icon name="trash" size={16} /></button></div></div>
                <div className="post-composer-metadata">
                  <label className="post-composer-field post-composer-field--wide"><span>Tiêu đề tài liệu trong thư viện</span><input value={card.title} onChange={(event) => updateDocumentCard(card.id, { title: event.target.value })} placeholder="Nhập tiêu đề tài liệu" /></label>
                  <label className="post-composer-field"><span>Khoa phụ trách</span><select disabled={catalogLoading || Boolean(catalogError)} value={card.faculty} onChange={(event) => updateDocumentCard(card.id, { faculty: event.target.value, major: '', subject: '' })}><option value="">{catalogLoading ? 'Đang tải khoa…' : 'Chọn khoa'}</option>{facultyOptions.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}</select></label>
                  <label className="post-composer-field"><span>Ngành học</span><select disabled={!card.faculty || catalogLoading || Boolean(catalogError)} value={card.major} onChange={(event) => updateDocumentCard(card.id, { major: event.target.value, subject: '' })}><option value="">Chọn ngành</option>{(facultyOptions.find((faculty) => String(faculty.id) === String(card.faculty))?.majors || []).map((major) => <option key={major.id} value={major.id}>{major.name}</option>)}</select></label>
                  <label className="post-composer-field"><span>Môn học</span><select disabled={!card.major || catalogLoading || Boolean(catalogError)} value={card.subject} onChange={(event) => updateDocumentCard(card.id, { subject: event.target.value })}><option value="">Chọn môn học</option>{(facultyOptions.find((faculty) => String(faculty.id) === String(card.faculty))?.majors || []).find((major) => String(major.id) === String(card.major))?.subjects?.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} - {subject.name}</option>)}</select></label>
                  <label className="post-composer-field"><span>Năm học</span><select value={card.academicYear} onChange={(event) => updateDocumentCard(card.id, { academicYear: event.target.value })}><option disabled value="">Chọn năm học</option>{getAcademicYearOptions().map((year) => <option key={year} value={year}>{year.replace('-', '–')}</option>)}</select></label>
                  <label className="post-composer-field"><span>Học kỳ</span><select value={card.semester} onChange={(event) => updateDocumentCard(card.id, { semester: event.target.value })}><option disabled value="">Chọn học kỳ</option><option value="FIRST">Học kỳ 1</option><option value="SECOND">Học kỳ 2</option><option value="SUMMER">Học kỳ hè</option></select></label>
                  <label className="post-composer-field"><span>Loại tài liệu</span><select value={card.type} onChange={(event) => updateDocumentCard(card.id, { type: event.target.value })}><option disabled value="">Chọn loại tài liệu</option>{documentTypeOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select></label>
                </div>
              </>}
            </>}
          </section>)}

          {sections.question && <section className={`post-composer-question${collapsed.question ? ' is-collapsed' : ''}`} aria-labelledby="question-title">
            <header><div><Icon name="question" size={19} /><strong id="question-title">Đặt câu hỏi Q&amp;A</strong></div><SectionControls name="question" label="mục câu hỏi" /></header>
            {!collapsed.question && <><label><span>Câu hỏi của bạn</span><input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Nhập câu hỏi ngắn gọn, rõ ràng" /></label><p>Phần nội dung phía trên có thể dùng để mô tả chi tiết vấn đề hoặc những gì bạn đã thử.</p></>}
          </section>}
        </div>

        <div className="post-composer-toolbar">
          <strong>Thêm vào bài viết</strong>
          <div>
            <button className={sections.images ? 'is-active is-green' : 'is-green'} aria-label="Thêm ảnh hoặc video" onClick={() => revealSection('images')} type="button"><Icon name="image" size={19} /></button>
            <button className={documentCards.length ? 'is-active is-blue' : 'is-blue'} aria-label="Thêm thẻ tài liệu" onClick={addDocumentCard} type="button"><Icon name="file" size={19} /></button>
            <button className={sections.question ? 'is-active is-orange' : 'is-orange'} aria-label="Đặt câu hỏi Q&A" onClick={() => revealSection('question')} type="button"><Icon name="question" size={19} /></button>
          </div>
        </div>
        {catalogError && documentCards.some((card) => card.file) && <p className="post-composer-submit-error" role="alert">{catalogError} Hãy đóng cửa sổ và mở lại để tải danh mục mới.</p>}
        {submitError && <p className="post-composer-submit-error" role="alert">{submitError}</p>}
        <footer className="post-composer-modal__footer"><button disabled={!canSubmit || isSubmitting} type="submit">{isSubmitting ? 'Đang gửi…' : 'Đăng bài'}</button></footer>
      </form>
    </section>
  </div>
}

function PostCard({ post, userInitial, currentUser, reported = false, onReport, onShare }) {
  const [liked, setLiked] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showComments, setShowComments] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState(null)
  const menuRef = useRef(null)
  const [comment, setComment] = useState('')
  const [comments, setComments] = useState([])
  const [commentsLoaded, setCommentsLoaded] = useState(false)
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentsError, setCommentsError] = useState('')
  const [nextCommentPage, setNextCommentPage] = useState(0)
  const [hasMoreComments, setHasMoreComments] = useState(false)
  const [commentSubmitting, setCommentSubmitting] = useState(false)
  const [addedCommentCount, setAddedCommentCount] = useState(0)
  const images = post.images || []

  useEffect(() => {
    if (!menuOpen) return undefined
    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  useEffect(() => {
    if (lightboxIndex === null) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setLightboxIndex(null)
      if (event.key === 'ArrowRight' && images.length > 1) {
        setLightboxIndex((index) => (index === null ? null : (index + 1) % images.length))
      }
      if (event.key === 'ArrowLeft' && images.length > 1) {
        setLightboxIndex((index) => (index === null ? null : (index - 1 + images.length) % images.length))
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [lightboxIndex, images.length])

  const isOwner = Boolean(post.authorId && currentUser?.id && post.authorId === currentUser.id)
  const loadComments = async (page = 0) => {
    if (commentsLoading) return
    setCommentsLoading(true)
    setCommentsError('')
    try {
      const response = await getPostComments(post.id, page)
      const result = response.result || { items: [], hasNext: false }
      setComments((current) => page === 0 ? result.items : [...current, ...result.items])
      setNextCommentPage(page + 1)
      setHasMoreComments(result.hasNext)
      setCommentsLoaded(true)
    } catch (failure) { setCommentsError(failure.message || 'Không thể tải bình luận.') }
    finally { setCommentsLoading(false) }
  }
  useEffect(() => {
    if (showComments && !commentsLoaded && !commentsLoading && !commentsError) loadComments()
  }, [showComments, commentsLoaded, commentsLoading, commentsError, post.id])
  const addComment = async (event) => {
    event.preventDefault()
    if (!comment.trim() || commentSubmitting) return
    setCommentSubmitting(true)
    setCommentsError('')
    try {
      const response = await createPostComment(post.id, comment.trim())
      setComments((items) => [response.result, ...items])
      setAddedCommentCount((count) => count + 1)
      setComment('')
      setCommentsLoaded(true)
      setShowComments(true)
    } catch (failure) { setCommentsError(failure.message || 'Không thể gửi bình luận.') }
    finally { setCommentSubmitting(false) }
  }
  const subjectLabel = post.subject && post.subject !== 'Bảng tin chung' ? post.subject : ''
  const visibleImages = images.slice(0, 4)
  const documents = post.documents || []
  const reactionCount = Number(post.reactions || 0) + (liked ? 1 : 0)
  const commentCount = Number(post.comments || 0) + addedCommentCount
  const shareCount = Number(post.shares || 0)
  const saveCount = Number(post.saves || 0) + (saved ? 1 : 0)
  const authorName = post.author || 'Thành viên EduShare'
  const authorInitials = post.authorInitial || post.initials || getInitials(post.author) || userInitial
  const authorTone = getAvatarTone(authorName)
  const activeUserName = currentUser?.fullName || 'Nguyễn Văn An'

  return <article className="feed-post">
    <header className="feed-post__header">
      <Link className="feed-post__author-link" to={`/feed/profile/${post.authorSlug || 'member'}`}><Avatar initials={authorInitials} tone={authorTone} /></Link>
      <div className="feed-post__identity">
        <div className="feed-post__author-row">
          <Link className="feed-post__author-name" to={`/feed/profile/${post.authorSlug || 'member'}`}>{authorName}</Link>
          {subjectLabel && (
            <>
              <span className="feed-post__subject-sep" aria-hidden="true">▸</span>
              <Link className="feed-post__subject-tag" to={post.subjectId ? `/subjects/${post.subjectId}` : '/subjects'}>{subjectLabel}</Link>
            </>
          )}
        </div>
        <div className="feed-post__submeta">
          <time className="feed-post__time">{formatPostTime(post.createdAt)}</time>
          <span className="feed-post__dot" aria-hidden="true">·</span>
          <span className="feed-post__audience"><Icon name="globe" size={12} /> {post.audience || 'Công khai sinh viên'}</span>
        </div>
      </div>
      <div className="feed-post__menu-wrap" ref={menuRef}>
        <button
          className="feed-icon-button"
          type="button"
          aria-label="Tùy chọn bài viết"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Icon name="more" />
        </button>
        {menuOpen && (
          <div className="feed-post__menu" role="menu">
            {isOwner ? (
              <Link
                className="feed-post__menu-item"
                role="menuitem"
                to={`/my-posts/${post.id}`}
                onClick={() => setMenuOpen(false)}
              >
                <Icon name="post" size={15} />
                <span>Quản lý bài viết</span>
              </Link>
            ) : (
              <button
                type="button"
                className="feed-post__menu-item is-danger"
                role="menuitem"
                disabled={reported}
                onClick={() => {
                  setMenuOpen(false)
                  onReport?.(post)
                }}
              >
                <Icon name="flag" size={15} />
                <span>{reported ? 'Đã báo cáo bài viết' : 'Báo cáo bài viết'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
    {(post.content || post.question) && <div className="feed-post__copy">{post.content && <p>{post.content}</p>}{post.question && <div className="feed-question"><Icon name="question" /><span><small>Câu hỏi thảo luận</small><strong>{post.question}</strong></span></div>}</div>}
    {visibleImages.length > 0 && (
      <div className={`feed-post-images feed-post-images--${Math.min(images.length, 4)}`}>
        {visibleImages.map((image, index) => (
          <button
            key={image.id || image.imageUrl || index}
            type="button"
            className="feed-post-images__tile"
            onClick={() => setLightboxIndex(index)}
            aria-label={`Xem ảnh ${index + 1}`}
          >
            <img src={image.imageUrl} alt={`Ảnh đính kèm ${index + 1}`} loading="lazy" />
            {images.length > 4 && index === 3 && (
              <span className="feed-post-images__more">+{images.length - 4}</span>
            )}
          </button>
        ))}
      </div>
    )}
    {documents.length > 0 && <section className="feed-post-uploads" aria-label="Tài liệu đính kèm">
      <header><span><Icon name="paperclip" size={15} /></span><strong>Tài liệu đính kèm</strong><small>{documents.length} tệp</small></header>
      {documents.map((document) => {
        const fileType = getDocumentType(document)
        const metadata = [fileType, Number.isFinite(Number(document.fileSize)) ? formatFileSize(Number(document.fileSize)) : null, document.subjectCode || document.subjectName].filter(Boolean).join(' · ')
        const available = document.available === true
        const Attachment = available ? Link : 'div'
        return <Attachment key={document.id}
          className={`feed-document-link${available ? '' : ' feed-document-link--unavailable'}`}
          to={available ? `/documents/${document.id}` : undefined}>
          <span className={`feed-document-link__type feed-document-link__type--${fileType.toLowerCase()}`}>{fileType}</span>
          <span className="feed-document-link__body">
            <b>{document.title || document.fileName || 'Tài liệu học tập'}</b>
            <small>{document.fileName || 'Tệp tài liệu'}</small>
            <em>{available ? metadata : 'Tài liệu hiện không khả dụng'}</em>
          </span>
          {available && <span className="feed-document-link__open">Mở tài liệu</span>}
        </Attachment>
      })}
    </section>}
    <div className="feed-post__stats">
      <span className="feed-post__reactions"><span className="feed-post__like-badge" aria-hidden="true"><Icon name="likeFilled" size={11} /></span> {reactionCount} lượt thích</span>
      <span className="feed-post__counts">
        <button type="button" className="feed-post__stat-btn" onClick={() => setShowComments((value) => !value)}>{commentCount} bình luận</button>
        <span aria-hidden="true">·</span>
        <span>{shareCount} lượt chia sẻ</span>
        <span aria-hidden="true">·</span>
        <span>{saveCount} lượt lưu</span>
      </span>
    </div>
    <div className="feed-post__actions">
      <button className={liked ? 'is-active' : ''} onClick={() => setLiked((value) => !value)} type="button"><Icon name={liked ? 'likeFilled' : 'like'} /> {liked ? 'Đã thích' : 'Thích'}</button>
      <button onClick={() => setShowComments((value) => !value)} type="button"><Icon name="comment" /> Bình luận</button>
      <button onClick={() => onShare?.(post)} type="button"><Icon name="share" /> Chia sẻ</button>
      <button className={saved ? 'is-active' : ''} onClick={() => setSaved((value) => !value)} type="button"><Icon name={saved ? 'bookmarkFilled' : 'bookmark'} /> {saved ? 'Đã lưu' : 'Lưu lại'}</button>
    </div>
    {showComments && <div className="feed-comments">
      {commentsLoading && !commentsLoaded && <p role="status">Đang tải bình luận…</p>}
      {commentsError && <p role="alert">{commentsError} <button type="button" onClick={() => loadComments(0)}>Thử lại</button></p>}
      {commentsLoaded && comments.length === 0 && <p>Chưa có bình luận.</p>}
      {comments.map((item) => (
        <div className="feed-comment" key={item.id}>
          <Avatar initials={getInitials(item.authorName)} tone={getAvatarTone(item.authorName)} size="small" />
          <div className="feed-comment__body">
            <div className="feed-comment__bubble">
              <strong>{item.authorName}</strong>
              <p>{item.content}</p>
            </div>
            <span className="feed-comment__meta"><time>{item.createdAt ? new Date(item.createdAt).toLocaleString('vi-VN') : 'Vừa xong'}</time></span>
          </div>
        </div>
      ))}
      {hasMoreComments && <button type="button" onClick={() => loadComments(nextCommentPage)} disabled={commentsLoading}>Tải thêm bình luận</button>}
      <form className="feed-comment-form" onSubmit={addComment}>
        <Avatar initials={userInitial} tone={getAvatarTone(activeUserName)} size="small" />
        <div className="feed-comment-form__pill">
          <label><span className="sr-only">Viết bình luận</span><input value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Viết bình luận công khai..." /></label>
          <button disabled={!comment.trim() || commentSubmitting} type="submit" aria-label="Gửi bình luận"><Icon name="send" size={16} /></button>
        </div>
      </form>
    </div>}
    {lightboxIndex !== null && images[lightboxIndex] && (
      <div
        className="feed-lightbox-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Trình xem ảnh bài viết"
        onMouseDown={(event) => event.target === event.currentTarget && setLightboxIndex(null)}
      >
        <div className="feed-lightbox">
          <button
            type="button"
            className="feed-lightbox__close"
            aria-label="Đóng trình xem ảnh"
            onClick={() => setLightboxIndex(null)}
          >
            <Icon name="close" size={20} />
          </button>
          {images.length > 1 && (
            <button
              type="button"
              className="feed-lightbox__nav feed-lightbox__nav--prev"
              aria-label="Ảnh trước"
              onClick={() => setLightboxIndex((index) => (index - 1 + images.length) % images.length)}
            >
              <Icon name="chevronLeft" size={22} />
            </button>
          )}
          <img src={images[lightboxIndex].imageUrl} alt={`Ảnh đính kèm ${lightboxIndex + 1}`} />
          {images.length > 1 && (
            <button
              type="button"
              className="feed-lightbox__nav feed-lightbox__nav--next"
              aria-label="Ảnh tiếp theo"
              onClick={() => setLightboxIndex((index) => (index + 1) % images.length)}
            >
              <Icon name="chevron" size={22} />
            </button>
          )}
          {images.length > 1 && (
            <div className="feed-lightbox__counter">{lightboxIndex + 1} / {images.length}</div>
          )}
        </div>
      </div>
    )}
  </article>
}

function RightSidebar({ posts = [] }) {
  const withDocs = posts.filter((post) => Boolean(post.documents?.length || post.attachment)).length
  const withQuestions = posts.filter((post) => Boolean(post.question)).length
  return <aside className="feed-sidebar feed-sidebar--right" aria-label="Thông tin nổi bật">
    <section className="feed-widget feed-summary-widget">
      <header><h2><Icon name="feed" size={17} /> Tóm tắt bảng tin</h2></header>
      <dl className="feed-summary-list">
        <div><dt>Bài viết</dt><dd className="tabular-nums">{posts.length}</dd></div>
        <div><dt>Có tài liệu</dt><dd className="tabular-nums">{withDocs}</dd></div>
        <div><dt>Câu hỏi</dt><dd className="tabular-nums">{withQuestions}</dd></div>
      </dl>
    </section>
    <section className="feed-widget feed-hot-docs">
      <header><h2><Icon name="file" size={17} /> Lối tắt học tập</h2><Link to="/explore">Mở kho</Link></header>
      <Link to="/explore?documentType=EXAM"><span className="doc-icon doc-icon--red"><Icon name="file" size={18} /></span><span><b>Đề thi &amp; ôn tập</b><small>Tra cứu đề thi đã kiểm duyệt theo môn</small></span></Link>
      <Link to="/explore?documentType=TEXTBOOK"><span className="doc-icon doc-icon--blue"><Icon name="book" size={18} /></span><span><b>Giáo trình &amp; bài giảng</b><small>Tổng hợp học liệu theo khoa và ngành</small></span></Link>
      <Link to="/my-posts"><span className="doc-icon doc-icon--green"><Icon name="post" size={18} /></span><span><b>Trạng thái bài đã đăng</b><small>Theo dõi kiểm duyệt và chỉnh sửa bài viết</small></span></Link>
    </section>
    <section className="feed-widget feed-guide-widget">
      <header><h2><Icon name="question" size={17} /> Quy định đăng bài</h2></header>
      <ul className="feed-guide-list">
        <li>Đính kèm tài liệu cần chọn đúng Khoa, Ngành, Môn học và Học kỳ.</li>
        <li>Bài viết công khai sẽ được kiểm duyệt trước khi hiển thị với cộng đồng.</li>
        <li>Chọn chế độ <strong>Chỉ mình tôi</strong> để lưu ghi chú cá nhân.</li>
      </ul>
    </section>
  </aside>
}

export default function FeedPage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { toast, notify, dismiss } = useToast()
  const [searchInput, setSearchInput] = useState('')
  const [activeFilter, setActiveFilter] = useState('all')
  const [feed, setFeed] = useState(null)
  const [feedError, setFeedError] = useState('')
  const [feedReload, setFeedReload] = useState(0)
  const [composerMode, setComposerMode] = useState(null)
  const [reportingPost, setReportingPost] = useState(null)
  const [reportedPostIds, setReportedPostIds] = useState(() => new Set())
  const userName = currentUser?.fullName || 'Nguyễn Văn An'
  const activeView = new URLSearchParams(location.search).get('view') === 'mine' ? 'mine' : 'all'
  const selectedPostId = new URLSearchParams(location.search).get('postId')
  useEffect(() => {
    let active = true
    setFeedError('')
    const loadPosts = activeView === 'mine' ? getMyFeedPosts : getFeedPosts
    const request = selectedPostId ? getPublicPost(selectedPostId).then((response) => ({ items: [response.result] })) : loadPosts(0, 10).then((response) => response.result || { items: [] })
    request.then((result) => { if (active) setFeed(result) }).catch((error) => {
      if (active) setFeedError(error.message || 'Không thể tải bảng tin.')
    })
    return () => { active = false }
  }, [activeView, feedReload, selectedPostId])

  const posts = feed?.items || []
  const filteredPosts = useMemo(() => {
    if (activeFilter === 'attachment') return posts.filter((post) => post.documents?.length || post.images?.length)
    if (activeFilter === 'question') return posts.filter((post) => post.question || post.content?.includes('?'))
    return posts
  }, [activeFilter, posts])
  const createPost = async ({ content, question, visibility, images = [], documents = [] }) => {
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
    setFeedReload((value) => value + 1)
    notify(visibilityValue === 'PRIVATE' ? 'Bài viết riêng tư đã được lưu.' : 'Bài viết đã được gửi kiểm duyệt thành công.')
  }
  const submitSearch = (event) => { event.preventDefault(); if (searchInput.trim()) navigate(`/explore?query=${encodeURIComponent(searchInput.trim())}`) }
  const handleSharePost = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText && typeof window !== 'undefined') {
        await navigator.clipboard.writeText(window.location.href)
      }
    } catch {
      // Clipboard may be unavailable in restricted contexts; still confirm action to user
    }
    notify('Đã sao chép liên kết bài viết.')
  }

  return <div className="feed-page">
    <HomeHeader activePage="feed" authenticated={authenticated} currentUser={currentUser} onLogout={onLogout} searchInput={searchInput} onSearchChange={(event) => setSearchInput(event.target.value)} onSearchSubmit={submitSearch} />
    <main className="feed-layout">
      <LeftSidebar activeView={activeView} userName={userName} userSubtitle={currentUser?.email || 'Thành viên EduShare'} />
      <section className="feed-stream" aria-label={activeView === 'mine' ? 'Bài viết của tôi' : 'Bảng tin học tập'}>
        <Composer userName={userName} onOpen={setComposerMode} />
        <div className="feed-filters" role="tablist" aria-label="Bộ lọc bài viết">{[['all', 'Tất cả thảo luận'], ['attachment', 'Có tài liệu đính kèm'], ['question', 'Có câu hỏi']].map(([value, label]) => <button className={activeFilter === value ? 'is-active' : ''} onClick={() => setActiveFilter(value)} role="tab" aria-selected={activeFilter === value} type="button" key={value}>{label}</button>)}</div>
        {feedError ? <div className="feed-empty feed-empty--error" role="alert"><Icon name="feed" size={28} /><strong>Không thể tải bảng tin</strong><span>{feedError}</span><button type="button" onClick={() => setFeedReload((value) => value + 1)}>Thử lại</button></div> : !feed ? <div className="feed-empty" role="status"><span>Đang tải bài viết…</span></div> : filteredPosts.length ? filteredPosts.map((post) => <PostCard post={post} userInitial={getInitials(userName)} currentUser={currentUser} reported={reportedPostIds.has(post.id)} onReport={setReportingPost} onShare={handleSharePost} key={post.id} />) : <div className="feed-empty"><Icon name="feed" size={28} /><strong>Chưa có bài viết phù hợp</strong><span>Hãy thử một bộ lọc khác hoặc bắt đầu cuộc thảo luận mới.</span></div>}
      </section>
      <RightSidebar posts={feed?.items || []} />
    </main>
    <PortalFooter authenticated={authenticated} />
    <PostComposerModal mode={composerMode} userName={userName} onClose={() => setComposerMode(null)} onSubmit={createPost} />
    <ReportModal
      open={Boolean(reportingPost)}
      targetType="POST"
      targetId={reportingPost?.id}
      targetLabel={reportingPost?.content || 'Bài viết có tệp đính kèm'}
      onClose={() => setReportingPost(null)}
      onSubmitted={() => {
        if (reportingPost?.id) {
          setReportedPostIds((previous) => new Set([...previous, reportingPost.id]))
        }
        notify('Đã gửi báo cáo bài viết. Cảm ơn bạn đã góp ý.')
      }}
    />
    <Toast toast={toast} onDismiss={dismiss} />
  </div>
}
