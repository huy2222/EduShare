import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import { getAcademicCatalog } from '../services/academicApi'
import { getMyDocumentDetail, submitMyDocumentForReview, updateMyDocument } from '../services/documentApi'
import { documentTypeOptions, getAcademicYearOptions, formatDocumentSize } from '../services/documentDisplay'
import '../styles/upload.css'
import '../styles/edit-document.css'

function EditIcon({ name, size = 20 }) {
  const paths = {
    file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h4M9 13h6M9 17h6" /></>,
    upload: <><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /><path d="m9 12 2 2 4-4" /></>,
    alert: <><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 9v5M12 17h.01" /></>,
    close: <><path d="M6 6l12 12M18 6 6 18" /></>,
  }
  return <svg aria-hidden="true" fill="none" height={size} viewBox="0 0 24 24" width={size} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">{paths[name]}</svg>
}

function findSubject(catalog, document) {
  for (const faculty of catalog) {
    for (const major of faculty.majors || []) {
      const subject = (major.subjects || []).find((item) => item.code === document.subjectCode || item.name === document.subjectName)
      if (subject) return { faculty, major, subject }
    }
  }
  return null
}

export default function EditMyDocumentPage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [document, setDocument] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [documentType, setDocumentType] = useState('LECTURE_NOTE')
  const [semester, setSemester] = useState('')
  const [academicYear, setAcademicYear] = useState('')
  const [facultyId, setFacultyId] = useState('')
  const [majorId, setMajorId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([getMyDocumentDetail(id), getAcademicCatalog()])
      .then(([detailResponse, catalogResponse]) => {
        if (!active) return
        const currentDocument = detailResponse.result.document
        const nextCatalog = catalogResponse.result || []
        const selection = findSubject(nextCatalog, currentDocument)
        setDocument(currentDocument)
        setCatalog(nextCatalog)
        setTitle(currentDocument.title || '')
        setDescription(currentDocument.description || '')
        setDocumentType(currentDocument.documentType || 'LECTURE_NOTE')
        setSemester(currentDocument.semester || '')
        setAcademicYear(currentDocument.academicYear || '')
        setFacultyId(selection ? String(selection.faculty.id) : '')
        setMajorId(selection ? String(selection.major.id) : '')
        setSubjectId(selection ? String(selection.subject.id) : '')
      })
      .catch((requestError) => active && setError(requestError.message || 'Không thể tải thông tin tài liệu.'))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [id])

  const selectedFaculty = catalog.find((faculty) => String(faculty.id) === facultyId)
  const availableMajors = selectedFaculty?.majors || []
  const selectedMajor = availableMajors.find((major) => String(major.id) === majorId)
  const availableSubjects = selectedMajor?.subjects || []
  const selectedSubject = availableSubjects.find((subject) => String(subject.id) === subjectId)

  const statusLabel = document?.status === 'REJECTED' ? 'Bị từ chối' : document?.status === 'APPROVED' ? 'Đã duyệt' : 'Chờ duyệt'
  const hasChanges = Boolean(
    selectedFile
      || title !== document?.title
      || description !== (document?.description || '')
      || documentType !== document?.documentType
      || semester !== (document?.semester || '')
      || academicYear !== (document?.academicYear || '')
      || selectedSubject?.code !== document?.subjectCode,
  )
  const canSave = useMemo(() => Boolean(title.trim() && facultyId && majorId && subjectId && (selectedFile ? selectedFile.size <= 25 * 1024 * 1024 : true)), [title, facultyId, majorId, subjectId, selectedFile])

  const handleFacultyChange = (event) => {
    const nextFacultyId = event.target.value
    const nextFaculty = catalog.find((faculty) => String(faculty.id) === nextFacultyId)
    const firstMajor = nextFaculty?.majors?.[0]
    const firstSubject = firstMajor?.subjects?.[0]
    setFacultyId(nextFacultyId)
    setMajorId(firstMajor ? String(firstMajor.id) : '')
    setSubjectId(firstSubject ? String(firstSubject.id) : '')
  }

  const handleMajorChange = (event) => {
    const nextMajorId = event.target.value
    const nextMajor = availableMajors.find((major) => String(major.id) === nextMajorId)
    setMajorId(nextMajorId)
    setSubjectId(nextMajor?.subjects?.[0] ? String(nextMajor.subjects[0].id) : '')
  }

  const metadata = {
    title: title.trim(), description: description.trim() || null, documentType,
    semester: semester || null, academicYear: academicYear || null,
    facultyId, majorId, subjectId,
  }

  const saveChanges = async (submitAfterSave = false) => {
    setError('')
    setMessage('')
    try {
      await updateMyDocument(id, metadata, selectedFile)
      if (submitAfterSave) await submitMyDocumentForReview(id)
      setMessage(submitAfterSave ? 'Đã lưu và gửi tài liệu chờ kiểm duyệt.' : 'Đã lưu thay đổi dưới dạng bản nháp.')
      setSelectedFile(null)
      const refreshed = await getMyDocumentDetail(id)
      setDocument(refreshed.result.document)
      if (submitAfterSave) navigate(`/my-documents/${id}`)
    } catch (requestError) {
      setError(requestError.message || 'Không thể lưu thay đổi tài liệu.')
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!canSave) return
    saveChanges(true)
  }

  return (
    <div className="edit-document-page">
      <HomeHeader authenticated={authenticated} currentUser={currentUser} onLogout={onLogout} searchInput={search} onSearchChange={(event) => setSearch(event.target.value)} onSearchSubmit={(event) => event.preventDefault()} />
      <main className="upload-main edit-document-main">
        <div className="upload-page-header edit-document-header"><div><nav className="upload-breadcrumb" aria-label="Đường dẫn"><Link to="/">Trang chủ</Link><span>›</span><Link to="/my-documents">Tài liệu của tôi</Link><span>›</span><span>Chỉnh sửa tài liệu</span></nav><h1>Chỉnh sửa tài liệu</h1><p>Cập nhật thông tin hoặc thay thế tệp tài liệu đã tải lên.</p></div>{document && <span className={`edit-document-status edit-document-status--${document.status.toLowerCase()}`}>{statusLabel}</span>}</div>
        {loading && <p className="edit-document-state" role="status">Đang tải thông tin tài liệu…</p>}
        {!loading && error && <p className="edit-document-state edit-document-state--error" role="alert">{error}</p>}
        {!loading && !error && document && <form className="upload-layout edit-document-layout" onSubmit={handleSubmit}>
          <div className="upload-layout__main">
            <section className="upload-card upload-file-card edit-current-file-card"><div className="upload-card__topline"><div className="upload-card-heading"><span className="upload-card-heading__icon upload-card-heading__icon--blue"><EditIcon name="file" size={22} /></span><div><h2>Tệp tài liệu</h2><p>Đang sử dụng tệp hiện tại hoặc chọn tệp mới để thay thế</p></div></div><span className="upload-required-pill edit-document-optional-pill">Không bắt buộc</span></div><div className="edit-current-file"><span className="edit-current-file__type">{document.fileType || 'FILE'}</span><div><strong>{document.fileName}</strong><small>{formatDocumentSize(document.fileSize)} · Tệp hiện tại</small></div><span className="edit-current-file__state"><EditIcon name="check" size={16} /> Đang sử dụng</span></div><label className="edit-replace-file" htmlFor="edit-document-file"><input accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt" className="upload-file-input" id="edit-document-file" onChange={(event) => setSelectedFile(event.target.files?.[0] || null)} type="file" /><span className="edit-replace-file__icon"><EditIcon name="upload" size={24} /></span><span><strong>{selectedFile ? selectedFile.name : 'Chọn tệp mới để thay thế'}</strong><small>{selectedFile ? `${formatDocumentSize(selectedFile.size)} · Tệp mới đã chọn` : 'Tối đa 25MB · PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT'}</small></span></label>{selectedFile && <button className="edit-clear-file" onClick={() => setSelectedFile(null)} type="button"><EditIcon name="close" size={14} /> Bỏ tệp mới</button>}</section>
            <section className="upload-card upload-details-card"><div className="upload-card-heading"><span className="upload-card-heading__icon upload-card-heading__icon--violet"><EditIcon name="file" size={22} /></span><div><h2>Thông tin chi tiết</h2><p>Các trường hiện tại đã được điền sẵn để bạn cập nhật.</p></div></div><div className="upload-fields"><label className="upload-field"><span>Tiêu đề tài liệu <b>*</b></span><input value={title} onChange={(event) => setTitle(event.target.value)} required type="text" /></label><label className="upload-field"><span className="upload-field__label-row"><span>Mô tả tài liệu</span><small>Không bắt buộc</small></span><textarea rows="4" value={description} onChange={(event) => setDescription(event.target.value)} /></label><div className="upload-select-grid"><label className="upload-field"><span>Khoa <b>*</b></span><select onChange={handleFacultyChange} value={facultyId}><option value="">Chọn khoa</option>{catalog.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}</select></label><label className="upload-field"><span>Ngành <b>*</b></span><select disabled={!facultyId} onChange={handleMajorChange} value={majorId}><option value="">Chọn ngành</option>{availableMajors.map((major) => <option key={major.id} value={major.id}>{major.name}</option>)}</select></label><label className="upload-field"><span>Môn học <b>*</b></span><select disabled={!majorId} onChange={(event) => setSubjectId(event.target.value)} value={subjectId}><option value="">Chọn môn học</option>{availableSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} - {subject.name}</option>)}</select></label></div><fieldset className="upload-document-types"><legend>Loại tài liệu <b>*</b></legend><div className="upload-document-types__grid">{documentTypeOptions.map(({ value, label }) => <label className={`upload-document-type${documentType === value ? ' upload-document-type--active' : ''}`} key={value}><input checked={documentType === value} name="documentType" onChange={() => setDocumentType(value)} type="radio" value={value} /><EditIcon name="file" size={18} /><span>{label}</span></label>)}</div></fieldset><div className="upload-semester-grid"><label className="upload-field"><span>Học kỳ</span><select value={semester} onChange={(event) => setSemester(event.target.value)}><option value="">Không chọn</option><option value="FIRST">Học kỳ 1</option><option value="SECOND">Học kỳ 2</option><option value="SUMMER">Học kỳ hè</option></select></label><label className="upload-field"><span>Năm học</span><select value={academicYear} onChange={(event) => setAcademicYear(event.target.value)}><option value="">Không chọn</option>{getAcademicYearOptions().map((year) => <option key={year} value={year}>{year.replace('-', '–')}</option>)}</select></label></div><section className="edit-change-warning"><span><EditIcon name="alert" size={19} /></span><p><strong>{selectedFile ? 'Tệp mới sẽ được quét virus lại' : 'Lưu ý khi chỉnh sửa'}</strong><br />{selectedFile ? 'Sau khi thay file, tài liệu sẽ quay lại trạng thái chờ quét và kiểm duyệt.' : 'Thay đổi nội dung có thể cần được ban kiểm duyệt xem xét lại.'}</p></section></div></section>
            <div className="edit-form-actions"><Link className="edit-cancel-button" to={`/my-documents/${id}`}>Hủy bỏ</Link><button className="edit-save-draft-button" disabled={!canSave || !hasChanges} onClick={() => saveChanges(false)} type="button">Lưu bản nháp</button><button className="upload-button upload-button--submit" disabled={!canSave || !hasChanges} type="submit"><EditIcon name="check" size={19} /> Lưu &amp; gửi duyệt</button></div>
            {message && <p className="edit-document-message" role="status">{message}</p>}
          </div>
          <aside className="upload-layout__aside"><section className="upload-card upload-review-card"><div className="upload-card-heading"><span className="upload-card-heading__icon upload-card-heading__icon--blue"><EditIcon name="shield" size={22} /></span><div><h2>Quy trình sau khi cập nhật</h2></div></div><div className="edit-process-list"><div><b>1</b><span><strong>Lưu thông tin mới</strong><small>Kiểm tra lại dữ liệu trước khi gửi</small></span></div><div><b>2</b><span><strong>Quét virus</strong><small>Chỉ áp dụng khi thay tệp</small></span></div><div><b>3</b><span><strong>Kiểm duyệt lại</strong><small>Tài liệu sẽ được đánh giá trước khi hiển thị</small></span></div></div></section><section className="upload-card upload-tip-card"><div className="upload-card-heading"><span className="upload-card-heading__icon upload-card-heading__icon--violet"><EditIcon name="alert" size={22} /></span><div><h2>Mẹo chỉnh sửa</h2></div></div><p className="upload-side-description">Giữ tiêu đề rõ ràng, chọn đúng môn học và kiểm tra tệp mới trước khi lưu để quá trình duyệt nhanh hơn.</p></section></aside>
        </form>}
      </main>
      <footer className="upload-footer">© 2024 EduShare Platform. All rights reserved.</footer>
    </div>
  )
}
