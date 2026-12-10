import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import PortalFooter from '../components/PortalFooter'
import { getAcademicCatalog, getDocumentScanStatus, uploadDocument } from '../services/documentApi'
import { documentTypeOptions, getAcademicYearOptions } from '../services/documentDisplay'
import '../styles/upload.css'

const reviewRules = [
  {
    title: 'Tiêu đề rõ ràng, chính xác',
    description: 'Không sử dụng ký tự đặc biệt vô nghĩa',
  },
  {
    title: 'Đúng môn học & chuyên ngành',
    description: 'Phân loại đúng để hỗ trợ người học khác',
  },
  {
    title: 'Nội dung học tập hợp lệ',
    description: 'Không vi phạm bản quyền hay tài liệu cấm',
  },
]

const documentTypeIcons = {
  LECTURE_NOTE: 'play', EXAM: 'quiz', SUMMARY: 'notes', TEXTBOOK: 'book',
}

const MAX_FILE_SIZE = 25 * 1024 * 1024
const PENDING_SCAN_STORAGE_KEY = 'edushare.pending-virus-scan'

function UploadIcon({ name, size = 22 }) {
  const paths = {
    chevron: <path d="m9 18 6-6-6-6" />,
    close: <><path d="M6 6l12 12" /><path d="M18 6 6 18" /></>,
    cloud: <><path d="M16 16l-4-4-4 4" /><path d="M12 12v9" /><path d="M20.4 17.5A5 5 0 0 0 18 8.2 7 7 0 0 0 4.3 10.8 4.5 4.5 0 0 0 5.5 19H8" /></>,
    fileUpload: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6" /><path d="m9 15 3-3 3 3" /><path d="M12 12v7" /></>,
    folderUpload: <><path d="M3 7h6l2 2h10v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /><path d="m9 16 3-3 3 3" /><path d="M12 13v6" /></>,
    fileText: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6" /><path d="M8 13h8M8 17h8" /></>,
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /><path d="m9 12 2 2 4-4" /></>,
    check: <path d="m7 12 3 3 7-7" />,
    play: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m10 9 5 3-5 3Z" /></>,
    quiz: <><path d="M9 4H5a2 2 0 0 0-2 2v14h14v-4" /><rect x="8" y="2" width="13" height="16" rx="2" /><path d="M13 7a2 2 0 1 1 2 2c-1 0-1.5.8-1.5 1.5" /><path d="M13.5 14h.01" /></>,
    notes: <><path d="M4 6h10M4 10h10M4 14h6" /><path d="m13 18 5-5 2 2-5 5-3 1Z" /></>,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H11V5H6.5A2.5 2.5 0 0 0 4 7.5Z" /><path d="M20 19.5a2.5 2.5 0 0 0-2.5-2.5H13V5h4.5A2.5 2.5 0 0 1 20 7.5Z" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" /></>,
  }

  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      viewBox="0 0 24 24"
      width={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
    >
      {paths[name]}
    </svg>
  )
}

function CardHeading({ id, icon, tone = 'blue', title, subtitle }) {
  return (
    <div className="upload-card-heading">
      <span className={`upload-card-heading__icon upload-card-heading__icon--${tone}`}>
        <UploadIcon name={icon} size={22} />
      </span>
      <div>
        <h2 id={id}>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </div>
  )
}

export default function UploadPage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const uploadFormRef = useRef(null)
  const [searchInput, setSearchInput] = useState('')
  const [title, setTitle] = useState('')
  const [scanTracking, setScanTracking] = useState(() => {
    try {
      return JSON.parse(window.sessionStorage.getItem(PENDING_SCAN_STORAGE_KEY) || 'null')
    } catch {
      return null
    }
  })
  const [documentType, setDocumentType] = useState('LECTURE_NOTE')
  const [semesterEnabled, setSemesterEnabled] = useState(true)
  const [selectedFile, setSelectedFile] = useState(null)
  const [faculties, setFaculties] = useState([])
  const [facultyId, setFacultyId] = useState('')
  const [majorId, setMajorId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [confirmationOpen, setConfirmationOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const scanFailureNoticeRef = useRef(null)

  const selectedFaculty = faculties.find((faculty) => String(faculty.id) === facultyId)
  const availableMajors = selectedFaculty?.majors || []
  const selectedMajor = availableMajors.find((major) => String(major.id) === majorId)
  const availableSubjects = selectedMajor?.subjects || []
  const formComplete = Boolean(
    title.trim()
      && selectedFile
      && selectedFile.size <= MAX_FILE_SIZE
      && facultyId
      && majorId
      && subjectId
      && documentType,
  )

  useEffect(() => {
    let active = true

    getAcademicCatalog()
      .then((response) => {
        if (!active) return
        const nextFaculties = response.result || []
        const firstFaculty = nextFaculties[0]
        const firstMajor = firstFaculty?.majors?.[0]
        const firstSubject = firstMajor?.subjects?.[0]

        setFaculties(nextFaculties)
        setFacultyId(firstFaculty ? String(firstFaculty.id) : '')
        setMajorId(firstMajor ? String(firstMajor.id) : '')
        setSubjectId(firstSubject ? String(firstSubject.id) : '')
      })
      .catch((error) => {
        if (active) setCatalogError(error.message || 'Không thể tải danh mục học vụ.')
      })
      .finally(() => {
        if (active) setCatalogLoading(false)
      })

    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!toast) return undefined

    const timeoutId = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timeoutId)
  }, [toast])

  useEffect(() => {
    if (!scanTracking) return undefined

    let active = true
    let timeoutId
    const checkScanStatus = async () => {
      let nextDelay = 10000
      let shouldContinue = true
      try {
        const response = await getDocumentScanStatus(scanTracking.id)
        if (!active) return
        const status = response.result?.scanStatus
        if (status === 'CLEAN') {
          scanFailureNoticeRef.current = null
          setToast({
            type: 'success',
            message: `Tài liệu “${scanTracking.title}” đã quét an toàn và đang chờ kiểm duyệt.`,
          })
          window.sessionStorage.removeItem(PENDING_SCAN_STORAGE_KEY)
          setScanTracking(null)
          shouldContinue = false
        } else if (status === 'INFECTED') {
          scanFailureNoticeRef.current = null
          setToast({
            type: 'error',
            message: `Tài liệu “${scanTracking.title}” bị phát hiện mã độc và đã bị chặn.`,
          })
          window.sessionStorage.removeItem(PENDING_SCAN_STORAGE_KEY)
          setScanTracking(null)
          shouldContinue = false
        } else if (status === 'FAILED') {
          if (scanFailureNoticeRef.current !== scanTracking.id) {
            scanFailureNoticeRef.current = scanTracking.id
            setToast({
              type: 'warning',
              message: `Dịch vụ quét virus đang tạm thời lỗi. Hệ thống sẽ tự động thử lại tài liệu “${scanTracking.title}”.`,
            })
          }
          // Align the UI with the backend retry cooldown instead of polling every few seconds.
          nextDelay = 30000
        }
      } catch {
        // Keep tracking, but give a temporary network failure time to recover.
        nextDelay = 15000
      }

      if (active && shouldContinue) {
        timeoutId = window.setTimeout(checkScanStatus, nextDelay)
      }
    }

    checkScanStatus()
    return () => {
      active = false
      if (timeoutId) window.clearTimeout(timeoutId)
    }
  }, [scanTracking])

  const handleSearch = (event) => {
    event.preventDefault()
  }

  const handleFacultyChange = (event) => {
    const nextFacultyId = event.target.value
    const nextFaculty = faculties.find((faculty) => String(faculty.id) === nextFacultyId)
    const firstMajor = nextFaculty?.majors?.[0]
    const firstSubject = firstMajor?.subjects?.[0]

    setFacultyId(nextFacultyId)
    setMajorId(firstMajor ? String(firstMajor.id) : '')
    setSubjectId(firstSubject ? String(firstSubject.id) : '')
  }

  const handleMajorChange = (event) => {
    const nextMajorId = event.target.value
    const nextMajor = availableMajors.find((major) => String(major.id) === nextMajorId)
    const firstSubject = nextMajor?.subjects?.[0]

    setMajorId(nextMajorId)
    setSubjectId(firstSubject ? String(firstSubject.id) : '')
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    setToast(null)

    if (!authenticated) {
      setToast({ type: 'error', message: 'Vui lòng đăng nhập trước khi tải tài liệu.' })
      return
    }
    if (!selectedFile) {
      setToast({ type: 'error', message: 'Vui lòng chọn tệp tài liệu.' })
      return
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      setToast({ type: 'error', message: 'Tệp tài liệu không được vượt quá 25MB.' })
      return
    }
    if (!facultyId || !majorId || !subjectId) {
      setToast({ type: 'error', message: 'Vui lòng chọn đầy đủ khoa, ngành và môn học.' })
      return
    }

    setConfirmationOpen(true)
  }

  const handleConfirmedSubmit = async () => {
    const form = uploadFormRef.current
    if (!form || submitting) return

    const formData = new FormData(form)
    const metadata = {
      title: title.trim(),
      description: String(formData.get('description') || '').trim() || null,
      documentType,
      semester: semesterEnabled ? formData.get('semester') : null,
      academicYear: semesterEnabled ? formData.get('academicYear') : null,
      facultyId,
      majorId,
      subjectId,
    }

    setSubmitting(true)
    try {
      const response = await uploadDocument(metadata, selectedFile)
      setConfirmationOpen(false)
      const pendingScan = { id: response.result.id, title: response.result.title }
      window.sessionStorage.setItem(PENDING_SCAN_STORAGE_KEY, JSON.stringify(pendingScan))
      setScanTracking(pendingScan)
      setToast({
        type: 'success',
        message: `Tải lên thành công. Tài liệu “${response.result.title}” đang được quét virus.`,
      })
    } catch (error) {
      setConfirmationOpen(false)
      if (!error.sessionExpired) {
        setToast({
          type: 'error',
          message: error.message || 'Không thể tải tài liệu lên. Vui lòng thử lại.',
        })
      }
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    if (!confirmationOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) setConfirmationOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmationOpen, submitting])

  return (
    <div className="upload-page">
      <HomeHeader
        activePage="upload"
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
        onSearchChange={(event) => setSearchInput(event.target.value)}
        searchInput={searchInput}
      />

      <main id="main-content" className="upload-main">
        <div className="upload-page-header">
          <div>
            <nav className="upload-breadcrumb" aria-label="Đường dẫn trang">
              <Link to="/">Trang chủ</Link>
              <UploadIcon name="chevron" size={16} />
              <Link to="/my-documents">Tài liệu của tôi</Link>
              <UploadIcon name="chevron" size={16} />
              <span>Tải lên</span>
            </nav>
            <h1>Tải tài liệu lên</h1>
          </div>
        </div>

        <form
          aria-busy={submitting}
          className="upload-layout"
          id="upload-document-form"
          onSubmit={handleSubmit}
          ref={uploadFormRef}
        >
          <div className="upload-layout__main">
            <section className="upload-card upload-file-card" aria-labelledby="upload-file-title">
              <div className="upload-card__topline">
                <CardHeading
                  id="upload-file-title"
                  icon="fileUpload"
                  title="Tệp tài liệu"
                  subtitle="Dung lượng tối đa cho mỗi tệp là 25MB"
                />
                <span className="upload-required-pill">Bắt buộc</span>
              </div>

              <label className="upload-dropzone" htmlFor="document-file">
                <input
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt"
                  className="upload-file-input"
                  id="document-file"
                  name="documentFile"
                  onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
                  required
                  type="file"
                />
                <span className="upload-dropzone__icon"><UploadIcon name="folderUpload" size={37} /></span>
                <span className="upload-dropzone__title">
                  {selectedFile ? <b>{selectedFile.name}</b> : <><b>Kéo thả tệp vào đây</b> hoặc chọn tệp từ thiết bị</>}
                </span>
                <span className="upload-dropzone__caption">Hỗ trợ tối đa 25MB: <strong>PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT</strong></span>
              </label>
            </section>

            <section className="upload-card upload-details-card" aria-labelledby="upload-details-title">
              <CardHeading
                id="upload-details-title"
                icon="fileText"
                tone="violet"
                title="Thông tin chi tiết"
                subtitle="Cung cấp thông tin chuẩn xác để sinh viên dễ dàng tra cứu"
              />

              <div className="upload-fields">
                <label className="upload-field">
                  <span>Tiêu đề tài liệu <b>*</b></span>
                  <input
                    name="title"
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="VD: Slide bài giảng Cấu trúc dữ liệu và Giải thuật - Chương 1"
                    required
                    type="text"
                    value={title}
                  />
                </label>

                <label className="upload-field">
                  <span className="upload-field__label-row">
                    <span>Mô tả tài liệu</span>
                    <small>Không bắt buộc</small>
                  </span>
                  <textarea
                    name="description"
                    placeholder="Nhóm nội dung chính, tóm tắt ngắn gọn hoặc hướng dẫn sử dụng tài liệu..."
                    rows="3"
                  />
                </label>

                <div className="upload-select-grid">
                  <label className="upload-field">
                    <span>Khoa <b>*</b></span>
                    <select
                      disabled={catalogLoading}
                      name="facultyId"
                      onChange={handleFacultyChange}
                      required
                      value={facultyId}
                    >
                      <option value="">{catalogLoading ? 'Đang tải danh mục...' : 'Chọn khoa'}</option>
                      {faculties.map((faculty) => (
                        <option key={faculty.id} value={faculty.id}>{faculty.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="upload-field">
                    <span>Ngành <b>*</b></span>
                    <select
                      disabled={!facultyId || catalogLoading}
                      name="majorId"
                      onChange={handleMajorChange}
                      required
                      value={majorId}
                    >
                      <option value="">Chọn ngành</option>
                      {availableMajors.map((major) => (
                        <option key={major.id} value={major.id}>{major.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="upload-field">
                    <span>Môn học <b>*</b></span>
                    <select
                      disabled={!majorId || catalogLoading}
                      name="subjectId"
                      onChange={(event) => setSubjectId(event.target.value)}
                      required
                      value={subjectId}
                    >
                      <option value="">Chọn môn học</option>
                      {availableSubjects.map((subject) => (
                        <option key={subject.id} value={subject.id}>
                          {subject.code} - {subject.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {catalogError && <p className="upload-field-error" role="alert">{catalogError}</p>}

                <fieldset className="upload-document-types">
                  <legend>Loại tài liệu <b>*</b></legend>
                  <div className="upload-document-types__grid">
                    {documentTypeOptions.map((type) => (
                      <label
                        className={`upload-document-type${documentType === type.value ? ' upload-document-type--active' : ''}`}
                        key={type.value}
                      >
                        <input
                          checked={documentType === type.value}
                          name="documentType"
                          onChange={() => setDocumentType(type.value)}
                          type="radio"
                          value={type.value}
                        />
                          <UploadIcon name={documentTypeIcons[type.value] || 'fileText'} size={20} />
                        <span>{type.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <section className="upload-extra-section upload-semester-section" aria-labelledby="semester-title">
                  <div className="upload-extra-heading">
                    <div>
                      <h3 id="semester-title"><UploadIcon name="calendar" size={19} /> Thông tin học kỳ &amp; năm học</h3>
                      <p>Giúp sinh viên tìm kiếm tài liệu theo học kỳ và năm học dễ dàng hơn.</p>
                    </div>
                    <label className="upload-toggle">
                      <span>Thêm thông tin</span>
                      <input
                        checked={semesterEnabled}
                        onChange={(event) => setSemesterEnabled(event.target.checked)}
                        type="checkbox"
                      />
                      <i aria-hidden="true" />
                    </label>
                  </div>

                  {semesterEnabled && (
                    <div className="upload-semester-grid">
                      <label className="upload-field">
                        <span>Học kỳ</span>
                        <select defaultValue="FIRST" name="semester">
                          <option value="FIRST">Học kỳ 1</option>
                          <option value="SECOND">Học kỳ 2</option>
                          <option value="SUMMER">Học kỳ hè</option>
                        </select>
                      </label>
                      <label className="upload-field">
                        <span>Năm học</span>
                        <select defaultValue={getAcademicYearOptions()[0]} name="academicYear">
                          {getAcademicYearOptions().map((year) => <option key={year} value={year}>{year.replace('-', '–')}</option>)}
                        </select>
                      </label>
                    </div>
                  )}
                </section>

              </div>
            </section>

            <div className="upload-form-actions">
              <button
                className="upload-button upload-button--submit"
                disabled={!formComplete || submitting || catalogLoading}
                type="submit"
              >
                <UploadIcon name="cloud" size={21} />
                Gửi tài liệu
              </button>
            </div>
          </div>

          <aside className="upload-layout__aside">
            <section className="upload-card upload-review-card" aria-labelledby="review-title">
              <CardHeading id="review-title" icon="shield" title="Quy chế kiểm duyệt" />
              <p className="upload-side-description">
                Tài liệu của bạn sẽ được quản trị viên kiểm duyệt trước khi hiển thị công khai trên nền tảng EduShare.
              </p>

              <div className="upload-rule-list">
                {reviewRules.map((rule) => (
                  <div className="upload-rule" key={rule.title}>
                    <span className="upload-rule__check"><UploadIcon name="check" size={16} /></span>
                    <span><strong>{rule.title}</strong><small>{rule.description}</small></span>
                  </div>
                ))}
              </div>

            </section>
          </aside>

        </form>
      </main>

      {confirmationOpen && (
        <div
          className="upload-confirm-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submitting) setConfirmationOpen(false)
          }}
          role="presentation"
        >
          <section
            aria-labelledby="upload-confirm-title"
            aria-modal="true"
            className="upload-confirm-dialog"
            role="dialog"
          >
            <span className="upload-confirm-dialog__icon"><UploadIcon name="cloud" size={27} /></span>
            <h2 id="upload-confirm-title">Xác nhận gửi tài liệu</h2>
            <p>Bạn đã chắc chắn muốn gửi tài liệu này lên EduShare?</p>
            <div className="upload-confirm-dialog__actions">
              <button
                className="upload-button upload-button--cancel"
                disabled={submitting}
                onClick={() => setConfirmationOpen(false)}
                type="button"
              >
                Hủy
              </button>
              <button
                className="upload-button upload-button--submit"
                disabled={submitting}
                onClick={handleConfirmedSubmit}
                type="button"
              >
                <UploadIcon name="cloud" size={20} />
                {submitting ? 'Đang gửi...' : 'Gửi tài liệu'}
              </button>
            </div>
          </section>
        </div>
      )}

      {toast && (
        <div
          aria-live="polite"
          className={`upload-toast upload-toast--${toast.type}`}
          role={toast.type === 'error' ? 'alert' : 'status'}
        >
          <span className="upload-toast__icon">
          <UploadIcon name={toast.type === 'success' ? 'check' : toast.type === 'warning' ? 'shield' : 'close'} size={18} />
          </span>
          <p>{toast.message}</p>
          <button aria-label="Đóng thông báo" onClick={() => setToast(null)} type="button">
            <UploadIcon name="close" size={17} />
          </button>
        </div>
      )}

      <PortalFooter authenticated={authenticated} />
    </div>
  )
}
