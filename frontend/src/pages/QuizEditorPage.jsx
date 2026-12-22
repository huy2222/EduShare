import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import LibraryIcon from '../components/LibraryIcon'
import LibraryLayout from '../components/LibraryLayout'
import QuizDocxImportModal from '../components/QuizDocxImportModal'
import Toast, { useToast } from '../components/Toast'
import { getAcademicCatalog } from '../services/academicApi'
import { getPublishedDocument, getPublishedDocuments } from '../services/libraryApi'
import {
  createQuiz,
  getQuizForEdit,
  updateQuiz,
  uploadQuizImage,
} from '../services/quizApi'
import { difficultyLabels, questionTypeLabels, visibilityLabels } from '../services/quizDisplay'
import '../styles/quiz.css'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function createBlankOption(correct = false, content = '') {
  return {
    localId: `opt-${Math.random().toString(36).slice(2, 10)}`,
    content,
    correct,
  }
}

function createBlankQuestion(type = 'SINGLE_CHOICE') {
  return {
    localId: `q-${Math.random().toString(36).slice(2, 10)}`,
    questionType: type,
    content: '',
    explanation: '',
    imageUploadId: '',
    imageUrl: '',
    imageAlt: '',
    uploadingImage: false,
    imageError: '',
    points: 1,
    options: type === 'TRUE_FALSE'
      ? [createBlankOption(true, 'Đúng'), createBlankOption(false, 'Sai')]
      : [createBlankOption(true, ''), createBlankOption(false, ''), createBlankOption(false, ''), createBlankOption(false, '')],
  }
}

export default function QuizEditorPage(props) {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialSubjectId = searchParams.get('subjectId') || ''
  const initialDocumentId = searchParams.get('documentId') || ''

  const [faculties, setFaculties] = useState([])
  const [subjectDocs, setSubjectDocs] = useState([])
  const [docsLoading, setDocsLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [facultyId, setFacultyId] = useState('')
  const [subjectId, setSubjectId] = useState(initialSubjectId)
  const [sourceDocumentId, setSourceDocumentId] = useState(initialDocumentId)
  const [difficulty, setDifficulty] = useState('INTERMEDIATE')
  const [visibility, setVisibility] = useState('PUBLIC')
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('')
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleOptions, setShuffleOptions] = useState(false)
  const [questions, setQuestions] = useState(() => [createBlankQuestion()])
  const [importModalOpen, setImportModalOpen] = useState(false)
  const importTriggerRef = useRef(null)

  const { toast, notify, dismiss } = useToast()

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')

    const tasks = [getAcademicCatalog()]
    if (isEdit) {
      tasks.push(getQuizForEdit(id))
    }

    Promise.all(tasks)
      .then(([catalogRes, quizRes]) => {
        if (!active) return
        const catalogData = catalogRes.result || []
        setFaculties(catalogData)

        if (isEdit && quizRes?.result) {
          const data = quizRes.result
          setTitle(data.title || '')
          setDescription(data.description || '')
          setFacultyId(data.facultyId || '')
          setSubjectId(data.subjectId || '')
          setSourceDocumentId(data.sourceDocumentId || '')
          setDifficulty(data.difficulty || 'INTERMEDIATE')
          setVisibility(data.visibility || 'PUBLIC')
          setTimeLimitMinutes(data.timeLimitSeconds ? String(Math.round(data.timeLimitSeconds / 60)) : '')
          setShuffleQuestions(Boolean(data.shuffleQuestions))
          setShuffleOptions(Boolean(data.shuffleOptions))
          setQuestions(
            data.questions?.length
              ? data.questions.map((q) => ({
                  localId: q.id || `q-${Math.random().toString(36).slice(2, 10)}`,
                  questionType: q.questionType || 'SINGLE_CHOICE',
                  content: q.content || '',
                  explanation: q.explanation || '',
                  imageUploadId: q.imageUploadId || '',
                  imageUrl: q.imageUrl || '',
                  imageAlt: q.imageAlt || '',
                  uploadingImage: false,
                  imageError: '',
                  points: q.points || 1,
                  options: (q.options || []).map((opt) => ({
                    localId: opt.id || `opt-${Math.random().toString(36).slice(2, 10)}`,
                    content: opt.content || '',
                    correct: Boolean(opt.correct),
                  })),
                }))
              : [createBlankQuestion()],
          )
        } else if (initialSubjectId) {
          const matchedFaculty = catalogData.find((fac) =>
            (fac.majors || []).some((m) => (m.subjects || []).some((s) => s.id === initialSubjectId)),
          )
          if (matchedFaculty) setFacultyId(matchedFaculty.id)
        }
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(err?.message || 'Không thể tải dữ liệu biểu mẫu quiz.')
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id, isEdit, initialSubjectId])

  const allSubjects = useMemo(() => {
    const map = new Map()
    const scopedFaculties = facultyId
      ? faculties.filter((fac) => fac.id === facultyId)
      : faculties
    scopedFaculties.forEach((fac) => {
      ;(fac.majors || []).forEach((major) => {
        ;(major.subjects || []).forEach((subj) => {
          if (!map.has(subj.id)) map.set(subj.id, subj)
        })
      })
    })
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [faculties, facultyId])

  useEffect(() => {
    if (!subjectId) {
      setSubjectDocs([])
      setDocsLoading(false)
      return undefined
    }
    let active = true
    setDocsLoading(true)
    getPublishedDocuments('', 0, { subjectId, size: 24 })
      .then(async (res) => {
        if (!active) return
        const items = res.result?.items || []
        if (sourceDocumentId && !items.some((doc) => doc.id === sourceDocumentId)) {
          try {
            const docRes = await getPublishedDocument(sourceDocumentId)
            if (active && docRes.result?.document) {
              setSubjectDocs([docRes.result.document, ...items])
              setDocsLoading(false)
              return
            }
          } catch {
            // Keep fetched subject docs even if linked document fetch fails.
          }
        }
        if (active) {
          setSubjectDocs(items)
          setDocsLoading(false)
        }
      })
      .catch(() => {
        if (active) {
          setSubjectDocs([])
          setDocsLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [subjectId, sourceDocumentId])

  function updateQuestion(qIndex, patch) {
    setQuestions((prev) => prev.map((q, idx) => (idx === qIndex ? { ...q, ...patch } : q)))
  }

  function handleQuestionTypeChange(qIndex, nextType) {
    setQuestions((prev) => prev.map((q, idx) => {
      if (idx !== qIndex) return q
      if (nextType === 'TRUE_FALSE') {
        return {
          ...q,
          questionType: nextType,
          options: [createBlankOption(true, 'Đúng'), createBlankOption(false, 'Sai')],
        }
      }
      let nextOptions = q.options
      if (q.questionType === 'TRUE_FALSE' || nextOptions.length < 2) {
        nextOptions = [createBlankOption(true, ''), createBlankOption(false, ''), createBlankOption(false, '')]
      }
      if (nextType === 'SINGLE_CHOICE') {
        let seenCorrect = false
        nextOptions = nextOptions.map((opt) => {
          if (opt.correct && !seenCorrect) {
            seenCorrect = true
            return opt
          }
          return { ...opt, correct: false }
        })
        if (!seenCorrect && nextOptions.length > 0) {
          nextOptions[0] = { ...nextOptions[0], correct: true }
        }
      }
      return { ...q, questionType: nextType, options: nextOptions }
    }))
  }

  function moveQuestion(index, delta) {
    setQuestions((prev) => {
      const target = index + delta
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  function duplicateQuestion(index) {
    setQuestions((prev) => {
      if (prev.length >= 100) return prev
      const src = prev[index]
      const copy = {
        ...src,
        localId: `q-${Math.random().toString(36).slice(2, 10)}`,
        options: src.options.map((o) => ({
          ...o,
          localId: `opt-${Math.random().toString(36).slice(2, 10)}`,
        })),
      }
      const next = [...prev]
      next.splice(index + 1, 0, copy)
      return next
    })
  }

  function removeQuestion(index) {
    setQuestions((prev) => prev.filter((_, idx) => idx !== index))
  }

  const hasExistingQuestionContent = useMemo(
    () => questions.some((q) => (
      q.content.trim() !== ''
      || q.explanation.trim() !== ''
      || q.imageUploadId !== ''
      || q.options.some((opt) => opt.content.trim() !== '' && opt.content !== 'Đúng' && opt.content !== 'Sai')
    )),
    [questions],
  )

  function handleCloseImportModal() {
    setImportModalOpen(false)
    window.setTimeout(() => {
      importTriggerRef.current?.focus()
    }, 0)
  }

  function handleApplyImportedQuestions({
    questions: imported,
    mode,
    suggestedTitle,
    suggestedDescription,
    truncatedByAppendLimit,
  }) {
    const mapped = imported.map((item) => ({
      localId: `q-${Math.random().toString(36).slice(2, 10)}`,
      questionType: item.questionType || 'SINGLE_CHOICE',
      content: item.content || '',
      explanation: item.explanation || '',
      imageUploadId: '',
      imageUrl: '',
      imageAlt: '',
      uploadingImage: false,
      imageError: '',
      points: item.points || 1,
      options: (item.options || []).map((opt) => createBlankOption(Boolean(opt.correct), opt.content || '')),
    }))

    if (mode === 'append' && hasExistingQuestionContent) {
      setQuestions((prev) => [...prev, ...mapped].slice(0, 100))
    } else {
      setQuestions(mapped)
    }

    if (suggestedTitle && !title.trim()) {
      setTitle(suggestedTitle)
    }
    if (suggestedDescription && !description.trim()) {
      setDescription(suggestedDescription)
    }

    setFormError('')
    handleCloseImportModal()
    notify(
      truncatedByAppendLimit > 0
        ? `Đã thêm ${mapped.length} câu hỏi từ tệp Word (${truncatedByAppendLimit} câu vượt giới hạn 100 câu đã bỏ qua).`
        : `Đã nhập ${mapped.length} câu hỏi từ tệp Word. Vui lòng rà soát trước khi lưu hoặc xuất bản.`,
    )
  }

  function toggleOptionCorrect(qIndex, optIndex) {
    setQuestions((prev) => prev.map((q, idx) => {
      if (idx !== qIndex) return q
      const nextOptions = q.options.map((opt, oIdx) => {
        if (q.questionType === 'MULTIPLE_CHOICE') {
          return oIdx === optIndex ? { ...opt, correct: !opt.correct } : opt
        }
        return { ...opt, correct: oIdx === optIndex }
      })
      return { ...q, options: nextOptions }
    }))
  }

  function updateOptionContent(qIndex, optIndex, content) {
    setQuestions((prev) => prev.map((q, idx) => {
      if (idx !== qIndex) return q
      return {
        ...q,
        options: q.options.map((opt, oIdx) => (oIdx === optIndex ? { ...opt, content } : opt)),
      }
    }))
  }

  function addOption(qIndex) {
    setQuestions((prev) => prev.map((q, idx) => {
      if (idx !== qIndex || q.options.length >= 6) return q
      return { ...q, options: [...q.options, createBlankOption(false, '')] }
    }))
  }

  function removeOption(qIndex, optIndex) {
    setQuestions((prev) => prev.map((q, idx) => {
      if (idx !== qIndex || q.options.length <= 2) return q
      const next = q.options.filter((_, oIdx) => oIdx !== optIndex)
      if (!next.some((o) => o.correct)) {
        next[0] = { ...next[0], correct: true }
      }
      return { ...q, options: next }
    }))
  }

  async function handleImageSelected(qIndex, file) {
    if (!file) return
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      updateQuestion(qIndex, { imageError: 'Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP.' })
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      updateQuestion(qIndex, { imageError: 'Dung lượng ảnh không được vượt quá 5 MB.' })
      return
    }
    updateQuestion(qIndex, { uploadingImage: true, imageError: '' })
    try {
      const response = await uploadQuizImage(file)
      const result = response.result
      updateQuestion(qIndex, {
        uploadingImage: false,
        imageUploadId: result.uploadReference,
        imageUrl: result.imageUrl,
        imageAlt: file.name ? `Hình minh họa ${file.name}` : 'Hình minh họa câu hỏi',
        imageError: '',
      })
    } catch (err) {
      updateQuestion(qIndex, {
        uploadingImage: false,
        imageError: err?.message || 'Không thể tải ảnh lên.',
      })
    }
  }

  function validateBeforeSave(publish) {
    if (!title.trim()) return 'Vui lòng nhập tiêu đề bộ quiz.'
    if (!subjectId) return 'Vui lòng chọn môn học.'
    const mins = timeLimitMinutes.trim() === '' ? null : Number(timeLimitMinutes)
    if (mins !== null && (!Number.isInteger(mins) || mins < 1 || mins > 180)) {
      return 'Thời gian làm bài phải từ 1 đến 180 phút.'
    }
    if (publish && questions.length === 0) {
      return 'Bộ quiz cần ít nhất 1 câu hỏi trước khi xuất bản.'
    }
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i]
      if (!q.content.trim()) return `Câu ${i + 1}: vui lòng nhập nội dung câu hỏi.`
      if (q.uploadingImage) return `Câu ${i + 1}: ảnh đang được tải lên, vui lòng chờ.`
      if (q.options.some((opt) => !opt.content.trim())) {
        return `Câu ${i + 1}: vui lòng điền đầy đủ nội dung tất cả đáp án.`
      }
      const correctCount = q.options.filter((opt) => opt.correct).length
      if (q.questionType === 'SINGLE_CHOICE' && correctCount !== 1) {
        return `Câu ${i + 1}: loại một đáp án đúng phải chọn đúng 1 đáp án.`
      }
      if (q.questionType === 'MULTIPLE_CHOICE' && correctCount < 1) {
        return `Câu ${i + 1}: loại nhiều đáp án đúng phải chọn ít nhất 1 đáp án.`
      }
      if (q.questionType === 'TRUE_FALSE' && (q.options.length !== 2 || correctCount !== 1)) {
        return `Câu ${i + 1}: câu Đúng / Sai cần đúng 2 lựa chọn và 1 đáp án đúng.`
      }
    }
    return ''
  }

  async function handleSave(publish) {
    const errorMsg = validateBeforeSave(publish)
    if (errorMsg) {
      setFormError(errorMsg)
      return
    }
    setFormError('')
    setSaving(true)

    const mins = timeLimitMinutes.trim() === '' ? null : Number(timeLimitMinutes)
    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      subjectId,
      sourceDocumentId: sourceDocumentId || null,
      difficulty,
      visibility,
      publish,
      timeLimitSeconds: mins ? mins * 60 : null,
      shuffleQuestions,
      shuffleOptions,
      questions: questions.map((q) => ({
        questionType: q.questionType,
        content: q.content.trim(),
        explanation: q.explanation.trim() || null,
        imageUploadId: q.imageUploadId || null,
        imageAlt: q.imageUploadId ? (q.imageAlt.trim() || null) : null,
        points: Number(q.points) >= 1 ? Number(q.points) : 1,
        options: q.options.map((opt) => ({
          content: opt.content.trim(),
          correct: Boolean(opt.correct),
        })),
      })),
    }

    try {
      const response = isEdit
        ? await updateQuiz(id, payload)
        : await createQuiz(payload)
      const savedId = response.result?.id || id
      notify(response.message || (publish ? 'Đã xuất bản bộ quiz.' : 'Đã lưu nháp bộ quiz.'))
      navigate(`/quizzes/${savedId}`, { replace: true })
    } catch (err) {
      setFormError(err?.message || 'Không thể lưu bộ quiz.')
      setSaving(false)
    }
  }

  return (
    <LibraryLayout
      {...props}
      activePage="quizzes"
      breadcrumbs={[
        { label: 'Trắc nghiệm', to: '/quizzes' },
        { label: isEdit ? 'Chỉnh sửa bộ Quiz' : 'Tạo bộ Quiz mới' },
      ]}
    >
      <div className="quiz-heading">
        <div>
          <h1>{isEdit ? 'Chỉnh sửa bộ Quiz' : 'Tạo bộ Quiz mới'}</h1>
          <p>Soạn câu hỏi trắc nghiệm, đính kèm ảnh minh họa nếu cần và xuất bản ngay cho cộng đồng.</p>
        </div>
        <Link className="library-button" to={isEdit ? `/quizzes/${id}` : '/quizzes'}>
          Quay lại
        </Link>
      </div>

      {loading ? (
        <p className="quiz-related-status">Đang tải biểu mẫu…</p>
      ) : loadError ? (
        <div className="quiz-alert quiz-alert--error" role="alert">{loadError}</div>
      ) : (
        <div className="quiz-editor-layout">
          {formError && (
            <div className="quiz-alert quiz-alert--error" role="alert">{formError}</div>
          )}

          <section className="quiz-editor-card" aria-labelledby="quiz-meta-heading">
            <h2 id="quiz-meta-heading">Thông tin chung</h2>

            <div className="quiz-field">
              <label htmlFor="quiz-title">Tiêu đề bộ Quiz *</label>
              <input
                id="quiz-title"
                className="quiz-input"
                type="text"
                maxLength={200}
                placeholder="Ví dụ: Ôn tập chương 3"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="quiz-field">
              <label htmlFor="quiz-description">Mô tả ngắn</label>
              <textarea
                id="quiz-description"
                className="quiz-textarea"
                maxLength={2000}
                placeholder="Phạm vi kiến thức, lưu ý khi ôn tập..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="quiz-editor-grid">
              <div className="quiz-field">
                <label htmlFor="quiz-faculty">Lọc nhanh theo Khoa</label>
                <select
                  id="quiz-faculty"
                  className="quiz-select"
                  value={facultyId}
                  onChange={(e) => {
                    setFacultyId(e.target.value)
                    setSubjectId('')
                    setSourceDocumentId('')
                  }}
                >
                  <option value="">Tất cả các Khoa</option>
                  {faculties.map((fac) => (
                    <option key={fac.id} value={fac.id}>{fac.name}</option>
                  ))}
                </select>
              </div>

              <div className="quiz-field">
                <label htmlFor="quiz-subject">Môn học *</label>
                <select
                  id="quiz-subject"
                  className="quiz-select"
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value)
                    setSourceDocumentId('')
                  }}
                >
                  <option value="">Chọn môn học</option>
                  {allSubjects.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.code} · {subj.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="quiz-field">
              <label htmlFor="quiz-source-doc">Tài liệu nguồn liên kết (tùy chọn)</label>
              <select
                id="quiz-source-doc"
                className="quiz-select"
                disabled={!subjectId || docsLoading}
                value={sourceDocumentId}
                onChange={(e) => setSourceDocumentId(e.target.value)}
              >
                <option value="">
                  {docsLoading
                    ? 'Đang tải tài liệu của môn học…'
                    : subjectId && subjectDocs.length === 0
                      ? 'Không gắn tài liệu nguồn (chưa có tài liệu công khai thuộc môn này)'
                      : 'Không gắn tài liệu nguồn'}
                </option>
                {subjectDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>{doc.title}</option>
                ))}
              </select>
            </div>

            <div className="quiz-editor-grid quiz-editor-grid--3">
              <div className="quiz-field">
                <label htmlFor="quiz-difficulty">Độ khó</label>
                <select
                  id="quiz-difficulty"
                  className="quiz-select"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                >
                  {Object.entries(difficultyLabels).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>

              <div className="quiz-field">
                <label htmlFor="quiz-visibility">Chế độ hiển thị</label>
                <select
                  id="quiz-visibility"
                  className="quiz-select"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                >
                  {Object.entries(visibilityLabels).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>

              <div className="quiz-field">
                <label htmlFor="quiz-time-limit">Thời gian thi thử (phút)</label>
                <input
                  id="quiz-time-limit"
                  className="quiz-input"
                  type="number"
                  min={1}
                  max={180}
                  placeholder="Để trống nếu không giới hạn"
                  value={timeLimitMinutes}
                  onChange={(e) => setTimeLimitMinutes(e.target.value)}
                />
              </div>
            </div>

            <div className="quiz-toggles-row">
              <label className="quiz-checkbox-row">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                />
                <span>Mặc định trộn thứ tự câu hỏi</span>
              </label>
              <label className="quiz-checkbox-row">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                />
                <span>Mặc định trộn thứ tự đáp án</span>
              </label>
            </div>
          </section>

          <section className="quiz-question-list" aria-labelledby="quiz-questions-heading">
            <div className="quiz-related-section__header">
              <div>
                <h2 id="quiz-questions-heading">Danh sách câu hỏi ({questions.length})</h2>
                <p>Hỗ trợ trắc nghiệm 1 đáp án, nhiều đáp án, Đúng/Sai và ảnh minh họa (tối đa 5 MB). Tổng điểm bài làm tự động quy đổi về thang điểm 10.</p>
              </div>
              <div className="quiz-heading__actions">
                <button
                  ref={importTriggerRef}
                  type="button"
                  className="library-button"
                  onClick={() => setImportModalOpen(true)}
                >
                  <LibraryIcon name="document" size={16} />
                  <span>Nhập từ Word (.docx)</span>
                </button>
                <button
                  type="button"
                  className="library-button"
                  disabled={questions.length >= 100}
                  onClick={() => setQuestions((prev) => [...prev, createBlankQuestion()])}
                >
                  <LibraryIcon name="plus" size={16} />
                  <span>Thêm câu hỏi</span>
                </button>
              </div>
            </div>

            {questions.map((question, qIndex) => (
              <article key={question.localId} className="quiz-question-card">
                <div className="quiz-question-card__header">
                  <span className="quiz-question-card__index">Câu {qIndex + 1}</span>
                  <div className="quiz-question-card__controls">
                    <label className="sr-only" htmlFor={`q-type-${question.localId}`}>Loại câu hỏi {qIndex + 1}</label>
                    <select
                      id={`q-type-${question.localId}`}
                      className="quiz-select"
                      style={{ width: 'auto' }}
                      value={question.questionType}
                      onChange={(e) => handleQuestionTypeChange(qIndex, e.target.value)}
                    >
                      {Object.entries(questionTypeLabels).map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>

                    <label className="sr-only" htmlFor={`q-points-${question.localId}`}>Hệ số điểm câu {qIndex + 1}</label>
                    <input
                      id={`q-points-${question.localId}`}
                      className="quiz-input"
                      style={{ width: 84 }}
                      type="number"
                      min={1}
                      max={100}
                      title="Hệ số điểm của câu hỏi (tự quy đổi về thang 10)"
                      value={question.points}
                      onChange={(e) => updateQuestion(qIndex, { points: e.target.value })}
                    />

                    <button
                      type="button"
                      className="quiz-icon-btn"
                      aria-label={`Di chuyển câu ${qIndex + 1} lên`}
                      disabled={qIndex === 0}
                      onClick={() => moveQuestion(qIndex, -1)}
                    >
                      <LibraryIcon name="chevronUp" size={14} />
                    </button>
                    <button
                      type="button"
                      className="quiz-icon-btn"
                      aria-label={`Di chuyển câu ${qIndex + 1} xuống`}
                      disabled={qIndex === questions.length - 1}
                      onClick={() => moveQuestion(qIndex, 1)}
                    >
                      <LibraryIcon name="chevronDown" size={14} />
                    </button>
                    <button
                      type="button"
                      className="quiz-icon-btn"
                      onClick={() => duplicateQuestion(qIndex)}
                    >
                      Nhân bản
                    </button>
                    <button
                      type="button"
                      className="quiz-icon-btn quiz-icon-btn--danger"
                      aria-label={`Xóa câu ${qIndex + 1}`}
                      onClick={() => removeQuestion(qIndex)}
                    >
                      <LibraryIcon name="trash" size={14} />
                    </button>
                  </div>
                </div>

                <div className="quiz-field">
                  <label htmlFor={`q-content-${question.localId}`}>Nội dung câu hỏi *</label>
                  <textarea
                    id={`q-content-${question.localId}`}
                    className="quiz-textarea"
                    placeholder="Nhập câu hỏi..."
                    value={question.content}
                    onChange={(e) => updateQuestion(qIndex, { content: e.target.value })}
                  />
                </div>

                <div className="quiz-image-box">
                  <div className="quiz-question-card__controls" style={{ justifyContent: 'space-between' }}>
                    <span className="quiz-field-label">Ảnh minh họa (tùy chọn)</span>
                    <div>
                      <label className="quiz-icon-btn" htmlFor={`q-image-${question.localId}`}>
                        <LibraryIcon name="image" size={15} />
                        <span>{question.uploadingImage ? 'Đang tải ảnh…' : question.imageUrl ? 'Đổi ảnh khác' : 'Thêm ảnh'}</span>
                      </label>
                      <input
                        id={`q-image-${question.localId}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={question.uploadingImage}
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          handleImageSelected(qIndex, file)
                        }}
                      />
                    </div>
                  </div>

                  {question.imageError && (
                    <p style={{ margin: 0, color: 'var(--ed-danger)', fontSize: 13 }} role="alert">
                      {question.imageError}
                    </p>
                  )}

                  {question.imageUrl && (
                    <div className="quiz-image-box__preview">
                      <img
                        src={question.imageUrl}
                        alt={question.imageAlt || `Hình minh họa câu ${qIndex + 1}`}
                      />
                      <div className="quiz-image-box__meta">
                        <div className="quiz-field">
                          <label htmlFor={`q-alt-${question.localId}`}>Mô tả ảnh (hỗ trợ người đọc màn hình)</label>
                          <input
                            id={`q-alt-${question.localId}`}
                            className="quiz-input"
                            type="text"
                            maxLength={255}
                            placeholder="Ví dụ: Sơ đồ mạch logic hoặc đồ thị hàm số"
                            value={question.imageAlt}
                            onChange={(e) => updateQuestion(qIndex, { imageAlt: e.target.value })}
                          />
                        </div>
                        <button
                          type="button"
                          className="quiz-icon-btn quiz-icon-btn--danger"
                          style={{ width: 'fit-content' }}
                          onClick={() => updateQuestion(qIndex, { imageUploadId: '', imageUrl: '', imageAlt: '' })}
                        >
                          <LibraryIcon name="trash" size={14} />
                          <span>Gỡ ảnh</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="quiz-options-editor">
                  <span className="quiz-field-label">
                    Đáp án {question.questionType === 'MULTIPLE_CHOICE' ? '(chọn 1 hoặc nhiều đáp án đúng)' : '(chọn 1 đáp án đúng)'}
                  </span>
                  {question.options.map((opt, optIndex) => (
                    <div key={opt.localId} className="quiz-option-row">
                      <label className="quiz-option-row__toggle">
                        <input
                          type={question.questionType === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
                          name={`correct-${question.localId}`}
                          checked={opt.correct}
                          onChange={() => toggleOptionCorrect(qIndex, optIndex)}
                        />
                        <span>Đúng</span>
                      </label>
                      <label className="sr-only" htmlFor={`opt-${opt.localId}`}>
                        Nội dung đáp án {optIndex + 1} của câu {qIndex + 1}
                      </label>
                      <input
                        id={`opt-${opt.localId}`}
                        className="quiz-input"
                        type="text"
                        maxLength={1000}
                        placeholder={`Đáp án ${String.fromCharCode(65 + optIndex)}`}
                        value={opt.content}
                        onChange={(e) => updateOptionContent(qIndex, optIndex, e.target.value)}
                      />
                      {question.questionType !== 'TRUE_FALSE' && (
                        <button
                          type="button"
                          className="quiz-icon-btn quiz-icon-btn--danger"
                          aria-label={`Xóa đáp án ${optIndex + 1} của câu ${qIndex + 1}`}
                          disabled={question.options.length <= 2}
                          onClick={() => removeOption(qIndex, optIndex)}
                        >
                          <LibraryIcon name="close" size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                  {question.questionType !== 'TRUE_FALSE' && question.options.length < 6 && (
                    <button
                      type="button"
                      className="quiz-icon-btn"
                      style={{ width: 'fit-content' }}
                      onClick={() => addOption(qIndex)}
                    >
                      <LibraryIcon name="plus" size={14} />
                      <span>Thêm đáp án</span>
                    </button>
                  )}
                </div>

                <div className="quiz-field">
                  <label htmlFor={`q-exp-${question.localId}`}>Giải thích đáp án (hiển thị khi ôn tập / xem lại kết quả)</label>
                  <textarea
                    id={`q-exp-${question.localId}`}
                    className="quiz-textarea"
                    placeholder="Giải thích ngắn gọn lý do đáp án đúng..."
                    value={question.explanation}
                    onChange={(e) => updateQuestion(qIndex, { explanation: e.target.value })}
                  />
                </div>
              </article>
            ))}
          </section>

          <div className="quiz-editor-bar">
            <span style={{ fontSize: 14, color: 'var(--ed-ink-secondary)' }}>
              Tổng cộng <strong>{questions.length}</strong> câu hỏi
            </span>
            <div className="quiz-editor-bar__actions">
              <button
                type="button"
                className="library-button"
                disabled={saving}
                onClick={() => handleSave(false)}
              >
                {saving ? 'Đang lưu…' : 'Lưu nháp'}
              </button>
              <button
                type="button"
                className="library-button library-button--primary"
                disabled={saving}
                onClick={() => handleSave(true)}
              >
                {saving ? 'Đang xử lý…' : 'Xuất bản ngay'}
              </button>
            </div>
          </div>
        </div>
      )}

      <QuizDocxImportModal
        open={importModalOpen}
        onClose={handleCloseImportModal}
        onApply={handleApplyImportedQuestions}
        existingQuestionCount={questions.length}
        hasExistingContent={hasExistingQuestionContent}
        hasExistingTitle={Boolean(title.trim())}
        hasExistingDescription={Boolean(description.trim())}
      />

      <Toast toast={toast} onDismiss={dismiss} />
    </LibraryLayout>
  )
}
