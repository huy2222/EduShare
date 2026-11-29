import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import { apiPostForm, apiPostJson } from '../services/apiClient'
import { getAcademicCatalog } from '../services/academicApi'
import Toast, { useToast } from '../components/Toast'
import '../styles/feed.css'

const subjects = [
  { code: 'INT1705', name: 'Mạng máy tính', color: 'blue', count: 12 },
  { code: 'INT1402', name: 'Lập trình Java OOP', color: 'orange', count: 5 },
  { code: 'INT1301', name: 'Cấu trúc dữ liệu & GT', color: 'green' },
  { code: 'INT1604', name: 'Công nghệ phần mềm', color: 'purple' },
]

const initialPosts = [
  {
    id: '2f5b1c2e-2e35-4cf1-b8da-2fc31b2dc0a1',
    authorSlug: 'do-quoc-anh',
    author: 'ThS. Đỗ Quốc Anh',
    initials: 'QA',
    badge: true,
    time: '2 giờ trước',
    subject: 'Mạng máy tính (INT1705)',
    audience: 'Công khai sinh viên',
    text: 'Chào các bạn! Thầy gửi lại sơ đồ cấu hình phân vùng định tuyến OSPF Area 0 (Backbone) cùng bảng tổng hợp phân bổ địa chỉ IP con Subnetting để phục vụ ôn tập kiểm tra giữa kỳ tuần tới.',
    note: 'Các bạn tham khảo tài liệu giáo trình chuẩn đính kèm ở dưới. Nếu còn vướng mắc về cách phân chia VLSM hay định tuyến giữa các Router, các em cứ để lại câu hỏi trực tiếp dưới bài viết này nhé!',
    attachment: true,
    reactions: 48,
    comments: 15,
    shares: 8,
    saves: 12,
  },
  {
    id: 'b9de4f80-9dc0-4e6d-b6e2-b2a69bfb9a02',
    authorSlug: 'tran-minh-tri',
    author: 'Trần Minh Trí',
    initials: 'MT',
    time: '4 giờ trước',
    subject: 'Lập trình Java OOP (INT1402)',
    audience: 'Công khai sinh viên',
    text: 'Mình vừa tổng hợp xong bộ ghi chú về Interface, Abstract class và một số ví dụ dễ nhầm trong Java. Mọi người xem thử và góp ý giúp mình nhé!',
    question: 'Theo mọi người, khi nào nên ưu tiên Composition thay vì Inheritance?',
    reactions: 31,
    comments: 9,
    shares: 4,
    saves: 18,
  },
]

function Icon({ name, size = 18 }) {
  const paths = {
    feed: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 8h4M7 12h10M7 16h7" /></>,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
    bookmark: <path d="M6 3h12v18l-6-4-6 4Z" />,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
    paperclip: <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
    question: <><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 1 1 5.83 1c0 2-3 2-3 4M12 18h.01" /></>,
    globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 0 20M12 2a15.3 15.3 0 0 0 0 20" /></>,
    more: <><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>,
    like: <path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z" />,
    comment: <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" />,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.59 13.51 6.83 3.98M15.41 6.51 8.59 10.49" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    download: <><path d="M12 3v12M7 10l5 5 5-5" /><path d="M5 21h14" /></>,
    fire: <path d="M12 22c4.4 0 8-3.4 8-7.8 0-3.1-1.7-5.9-4.7-8.5.1 2.2-1 3.8-2.5 4.5.2-3.7-2-6.4-5.2-8.2.2 3.6-3.6 6.2-3.6 11.9C4 18.4 7.6 22 12 22Z" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6" /></>,
    collapse: <path d="m18 15-6-6-6 6" />,
    expand: <path d="m6 9 6 6 6-6" />,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function Avatar({ initials, tone = 'blue', online = false, size = 'normal' }) {
  return <span className={`feed-avatar feed-avatar--${tone} feed-avatar--${size}`}><span>{initials}</span>{online && <i aria-label="Đang trực tuyến" />}</span>
}

function LeftSidebar({ userName }) {
  return <aside className="feed-sidebar feed-sidebar--left" aria-label="Điều hướng bảng tin">
    <section className="feed-profile-card">
      <Avatar initials={(userName || 'A').slice(0, 1).toUpperCase()} online />
      <div><strong>{userName}</strong><span>Sinh viên K65 • CNTT &amp; TT</span></div>
    </section>
    <nav className="feed-side-nav">
      <Link className="is-active" to="/feed"><Icon name="feed" /> Bảng tin chung</Link>
      <Link to="/subjects"><Icon name="book" /> Môn học của tôi</Link>
      <Link to="/my-documents"><Icon name="file" /> Tài liệu đã lưu</Link>
      <Link to="/favorites"><Icon name="bookmark" /> Bài viết đã lưu</Link>
      <button type="button"><Icon name="users" /> Nhóm học tập</button>
    </nav>
    <section className="feed-subjects-card">
      <header><strong>Lối tắt môn học</strong><Link to="/subjects">Chỉnh sửa</Link></header>
      <div>{subjects.map((subject) => <Link to="/subjects" key={subject.code}>
        <span className={`feed-subject-icon feed-subject-icon--${subject.color}`}>{subject.name.slice(0, 2).toUpperCase()}</span>
        <span><b>{subject.name}</b><small>{subject.code}</small></span>
        {subject.count && <em>{subject.count}</em>}
      </Link>)}</div>
    </section>
  </aside>
}

function Composer({ userName, onOpen }) {
  return <section className="feed-composer">
    <div className="feed-composer__entry">
      <Avatar initials={(userName || 'A').slice(0, 1).toUpperCase()} />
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
      if (active) setAcademicCatalog(response.result || [])
    }).catch(() => {})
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
  const facultyOptions = academicCatalog.length
    ? academicCatalog
    : [{ id: 'fallback-faculty', name: 'Khoa Công nghệ thông tin', majors: [{ id: 'fallback-major', name: 'Mạng máy tính & Truyền thông', subjects: subjects.map((subject) => ({ id: subject.code, code: subject.code, name: subject.name })) }] }]
  const canSubmit = Boolean(content.trim() || question.trim() || images.length || attachedDocuments.length)
  const submit = async (event) => {
    event.preventDefault()
    if (!canSubmit || isSubmitting) return
    setIsSubmitting(true)
    setSubmitError('')
    try {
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
            <Avatar initials={(userName || 'A').slice(0, 1).toUpperCase()} />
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
                  <label className="post-composer-field"><span>Khoa phụ trách</span><select value={card.faculty} onChange={(event) => updateDocumentCard(card.id, { faculty: event.target.value, major: '', subject: '' })}><option disabled value="">Chọn khoa</option>{facultyOptions.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}</select></label>
                  <label className="post-composer-field"><span>Ngành học</span><select value={card.major} onChange={(event) => updateDocumentCard(card.id, { major: event.target.value, subject: '' })}><option disabled value="">Chọn ngành</option>{(facultyOptions.find((faculty) => String(faculty.id) === String(card.faculty))?.majors || []).map((major) => <option key={major.id} value={major.id}>{major.name}</option>)}</select></label>
                  <label className="post-composer-field"><span>Môn học</span><select value={card.subject} onChange={(event) => updateDocumentCard(card.id, { subject: event.target.value })}><option disabled value="">Chọn môn học</option>{(facultyOptions.find((faculty) => String(faculty.id) === String(card.faculty))?.majors || []).find((major) => String(major.id) === String(card.major))?.subjects?.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} - {subject.name}</option>)}</select></label>
                  <label className="post-composer-field"><span>Năm học</span><select value={card.academicYear} onChange={(event) => updateDocumentCard(card.id, { academicYear: event.target.value })}><option disabled value="">Chọn năm học</option><option value="2026-2027">2026–2027</option></select></label>
                  <label className="post-composer-field"><span>Học kỳ</span><select value={card.semester} onChange={(event) => updateDocumentCard(card.id, { semester: event.target.value })}><option disabled value="">Chọn học kỳ</option><option value="FIRST">Học kỳ 1</option><option value="SECOND">Học kỳ 2</option></select></label>
                  <label className="post-composer-field"><span>Loại tài liệu</span><select value={card.type} onChange={(event) => updateDocumentCard(card.id, { type: event.target.value })}><option disabled value="">Chọn loại tài liệu</option><option value="TEXTBOOK">Giáo trình</option><option value="LECTURE_NOTE">Bài giảng</option><option value="EXAM">Đề thi</option></select></label>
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
        {submitError && <p className="post-composer-submit-error" role="alert">{submitError}</p>}
        <footer className="post-composer-modal__footer"><button disabled={!canSubmit || isSubmitting} type="submit">{isSubmitting ? 'Đang gửi…' : 'Đăng bài'}</button></footer>
      </form>
    </section>
  </div>
}

function DocumentPreview() {
  return <div className="feed-document-preview">
    <div className="feed-preview-grid" aria-label="Xem trước nội dung tài liệu">
      <div className="feed-preview-slide feed-preview-slide--network"><b>OSPF Area 0 Backbone</b><div className="network-diagram"><i /><i /><i /><i /><span /></div><small>Sơ đồ OSPF Area 0</small></div>
      <div className="feed-preview-slide feed-preview-slide--table"><b>BẢNG PHÂN BỔ ĐỊA CHỈ IP</b><div className="mock-table">{Array.from({ length: 20 }, (_, index) => <i key={index} />)}</div><small>Bảng Subnetting CIDR &amp; VLSM</small></div>
    </div>
    <div className="feed-file-card"><span><Icon name="file" size={20} /></span><div><strong>Giao_trinh_Mang_may_tinh_2026_KiemTra.pdf</strong><small>5.2 MB • 148 trang <b>Đã duyệt Thư viện</b></small></div><button type="button"><Icon name="download" size={16} /> Tải về</button></div>
  </div>
}

function PostCard({ post, userInitial }) {
  const [liked, setLiked] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showComments, setShowComments] = useState(post.id === '2f5b1c2e-2e35-4cf1-b8da-2fc31b2dc0a1')
  const [comment, setComment] = useState('')
  const [comments, setComments] = useState(post.id === '2f5b1c2e-2e35-4cf1-b8da-2fc31b2dc0a1' ? [{ author: 'Nguyễn Văn An', text: 'Em cảm ơn Thầy nhiều ạ! Thầy cho em hỏi thêm phần router ID trong Area 0 nếu không cấu hình thủ công thì nó sẽ ưu tiên lấy địa chỉ IP của loopback interface cao nhất đúng không ạ?' }] : [])
  const addComment = (event) => {
    event.preventDefault()
    if (!comment.trim()) return
    setComments((items) => [...items, { author: 'Nguyễn Văn An', text: comment.trim() }])
    setComment('')
    setShowComments(true)
  }
  return <article className="feed-post">
    <header className="feed-post__header">
      <Link className="feed-post__author-link" to={`/feed/profile/${post.authorSlug || 'nguyen-van-an'}`}><Avatar initials={post.initials || userInitial} tone={post.id === 'b9de4f80-9dc0-4e6d-b6e2-b2a69bfb9a02' ? 'orange' : 'blue'} /></Link>
      <div><strong><Link className="feed-post__author-name" to={`/feed/profile/${post.authorSlug || 'nguyen-van-an'}`}>{post.author}</Link> {post.badge && <span className="feed-verified" title="Giảng viên đã xác minh"><Icon name="check" size={11} /></span>}</strong><span>{post.time} • đã đăng trong <Link to="/subjects">{post.subject}</Link></span><small><Icon name="globe" size={11} /> {post.audience}</small></div>
      <button className="feed-icon-button" type="button" aria-label="Tùy chọn bài viết"><Icon name="more" /></button>
    </header>
    <div className="feed-post__copy"><p>{post.text}</p>{post.note && <p>{post.note}</p>}{post.question && <div className="feed-question"><Icon name="question" /><span><small>Câu hỏi thảo luận</small><strong>{post.question}</strong></span></div>}</div>
    {post.attachment && !post.uploads && <DocumentPreview />}
    {post.uploads?.length > 0 && <div className="feed-post-uploads"><strong>Học liệu đã đính kèm</strong>{post.uploads.map((name) => <span key={name}><Icon name={/\.(png|jpe?g|gif|webp)$/i.test(name) ? 'image' : 'file'} size={16} /> {name}</span>)}</div>}
    <div className="feed-post__stats"><span><i>👍</i><i>❤</i> {post.reactions + (liked ? 1 : 0)} lượt thích</span><span>{post.comments + comments.length} bình luận · {post.shares} lượt chia sẻ · {post.saves + (saved ? 1 : 0)} lượt lưu</span></div>
    <div className="feed-post__actions">
      <button className={liked ? 'is-active' : ''} onClick={() => setLiked((value) => !value)} type="button"><Icon name="like" /> {liked ? 'Đã thích' : 'Thích'}</button>
      <button onClick={() => setShowComments((value) => !value)} type="button"><Icon name="comment" /> Bình luận</button>
      <button type="button"><Icon name="share" /> Chia sẻ</button>
      <button className={saved ? 'is-active' : ''} onClick={() => setSaved((value) => !value)} type="button"><Icon name="bookmark" /> {saved ? 'Đã lưu' : 'Lưu lại'}</button>
    </div>
    {showComments && <div className="feed-comments">
      {comments.map((item, index) => <div className="feed-comment" key={`${item.author}-${index}`}><Avatar initials={item.author.slice(0, 1)} size="small" /><div><strong>{item.author}</strong><p>{item.text}</p><span><button type="button">Thích</button><button type="button">Trả lời</button><time>1 giờ trước</time></span></div></div>)}
      <form className="feed-comment-form" onSubmit={addComment}><Avatar initials={userInitial} size="small" /><label><span className="sr-only">Viết bình luận</span><input value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Viết phản hồi học thuật hoặc thảo luận..." /></label><button disabled={!comment.trim()} type="submit" aria-label="Gửi bình luận"><Icon name="send" size={16} /></button></form>
    </div>}
  </article>
}

function RightSidebar() {
  const trending = [
    ['INT1705', 'Mạng máy tính', 340], ['INT1402', 'Lập trình Java', 215], ['MAT1093', 'Giải tích 2', 180],
  ]
  return <aside className="feed-sidebar feed-sidebar--right" aria-label="Thông tin nổi bật">
    <section className="feed-widget feed-trending"><header><h2><Icon name="fire" size={19} /> Môn học thảo luận sôi nổi</h2><i /></header>{trending.map(([code, name, count]) => <Link to="/subjects" key={code}><span><small>{code}</small><b>{name}</b></span><em>{count} bài viết hôm nay</em></Link>)}</section>
    <section className="feed-widget feed-hot-docs"><header><h2><Icon name="file" size={17} /> Tài liệu HOT trong tuần</h2><Link to="/explore">Xem thêm</Link></header><Link to="/documents/1"><span className="doc-icon doc-icon--red"><Icon name="file" size={18} /></span><span><b>Đề thi trắc nghiệm Kiến trúc máy tính</b><small>1.2k lượt tải · PDF · 45 trang</small></span></Link><Link to="/documents/2"><span className="doc-icon doc-icon--blue"><Icon name="file" size={18} /></span><span><b>Tổng hợp 100 bài tập OOP Java</b><small>980 lượt tải · ZIP · 18 MB</small></span></Link></section>
    <section className="feed-widget feed-online"><header><h2><Icon name="users" size={18} /> Bạn học đang trực tuyến</h2><span>24 bạn</span></header><div className="feed-online__list">{[['HL', 'Lê Hoàng Long', 'le-hoang-long', 'blue'], ['MT', 'Trần Minh Trí', 'tran-minh-tri', 'orange'], ['HG', 'Phạm Hương Giang', 'pham-huong-giang', 'pink'], ['TN', 'Trần Bảo Ngọc', 'tran-bao-ngoc', 'green'], ['QD', 'Quang Duy', 'quang-duy', 'blue']].map(([initials, name, slug, tone]) => <Link className="feed-online__person" to={`/feed/profile/${slug}`} key={name}><Avatar initials={initials} tone={tone} online /><b>{name}</b></Link>)}</div></section>
  </aside>
}

export default function FeedPage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const navigate = useNavigate()
  const { toast, notify, dismiss } = useToast()
  const [searchInput, setSearchInput] = useState('')
  const [activeFilter, setActiveFilter] = useState('all')
  const [posts, setPosts] = useState(initialPosts)
  const [composerMode, setComposerMode] = useState(null)
  const userName = currentUser?.fullName || 'Nguyễn Văn An'
  const filteredPosts = useMemo(() => activeFilter === 'attachment' ? posts.filter((post) => post.attachment) : activeFilter === 'question' ? posts.filter((post) => post.question) : posts, [activeFilter, posts])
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
    notify('Bài viết đã được gửi kiểm duyệt thành công.')
  }
  const submitSearch = (event) => { event.preventDefault(); if (searchInput.trim()) navigate(`/explore?query=${encodeURIComponent(searchInput.trim())}`) }

  return <div className="feed-page">
    <HomeHeader activePage="feed" authenticated={authenticated} currentUser={currentUser} onLogout={onLogout} searchInput={searchInput} onSearchChange={(event) => setSearchInput(event.target.value)} onSearchSubmit={submitSearch} />
    <main className="feed-layout">
      <LeftSidebar userName={userName} />
      <section className="feed-stream" aria-label="Bảng tin học tập">
        <Composer userName={userName} onOpen={setComposerMode} />
        <div className="feed-filters" role="tablist" aria-label="Bộ lọc bài viết">{[['all', 'Tất cả thảo luận'], ['following', 'Môn học theo dõi'], ['attachment', 'Có tài liệu đính kèm'], ['question', 'Chưa có lời giải']].map(([value, label]) => <button className={activeFilter === value ? 'is-active' : ''} onClick={() => setActiveFilter(value)} role="tab" aria-selected={activeFilter === value} type="button" key={value}>{label}</button>)}</div>
        {filteredPosts.length ? filteredPosts.map((post) => <PostCard post={post} userInitial={userName.slice(0, 1).toUpperCase()} key={post.id} />) : <div className="feed-empty"><Icon name="feed" size={28} /><strong>Chưa có bài viết phù hợp</strong><span>Hãy thử một bộ lọc khác hoặc bắt đầu cuộc thảo luận mới.</span></div>}
      </section>
      <RightSidebar />
    </main>
    <PostComposerModal mode={composerMode} userName={userName} onClose={() => setComposerMode(null)} onSubmit={createPost} />
    <Toast toast={toast} onDismiss={dismiss} />
  </div>
}
