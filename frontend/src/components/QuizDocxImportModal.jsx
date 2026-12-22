import { useEffect, useId, useRef, useState } from 'react'
import LibraryIcon from './LibraryIcon'
import { downloadQuizImportTemplate, importQuizFromDocx } from '../services/quizApi'
import { questionTypeLabels } from '../services/quizDisplay'

const MAX_DOCX_BYTES = 5 * 1024 * 1024
const MAX_QUIZ_QUESTIONS = 100

const TEMPLATE_SNIPPET = `Tiêu đề: Ôn tập Chương 3 - OOP
Mô tả: Câu hỏi trọng tâm về kế thừa và đa hình

Câu 1: Từ khóa nào trong Java dùng để kế thừa một lớp?
A. implements
B. extends
C. inherits
D. super
Đáp án: B
Giải thích: extends dùng cho lớp, implements dùng cho interface.

Câu 2: Chọn các tính chất cơ bản của OOP:
*A. Đóng gói
*B. Kế thừa
C. Biên dịch tức thời
*D. Đa hình`

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function validateDocxFile(file) {
  if (!file) return 'Vui lòng chọn tệp Word (.docx).'
  const lowerName = (file.name || '').trim().toLowerCase()
  if (lowerName.endsWith('.doc')) {
    return 'Định dạng .doc cũ chưa được hỗ trợ. Vui lòng mở tệp bằng Word, chọn Lưu dưới dạng (.docx) rồi tải lên lại.'
  }
  if (!lowerName.endsWith('.docx')) {
    return 'Chỉ hỗ trợ tệp Word định dạng .docx.'
  }
  if (file.size === 0) {
    return 'Tệp đang trống. Vui lòng kiểm tra lại trước khi tải lên.'
  }
  if (file.size > MAX_DOCX_BYTES) {
    return 'Dung lượng tệp Word không được vượt quá 5 MB.'
  }
  return ''
}

export default function QuizDocxImportModal({
  open,
  onClose,
  onApply,
  existingQuestionCount,
  hasExistingContent,
  hasExistingTitle,
  hasExistingDescription,
}) {
  const headingId = useId()
  const fileInputId = useId()
  const closeBtnRef = useRef(null)
  const fileInputRef = useRef(null)

  const [selectedFile, setSelectedFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [downloadingTemplate, setDownloadingTemplate] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [applyMode, setApplyMode] = useState(hasExistingContent ? 'append' : 'replace')
  const [applySuggestedMeta, setApplySuggestedMeta] = useState(true)

  useEffect(() => {
    if (!open) return undefined
    setApplyMode(hasExistingContent ? 'append' : 'replace')
    setApplySuggestedMeta(true)
    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus()
    }, 0)

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !parsing) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, hasExistingContent, parsing, onClose])

  if (!open) return null

  const remainingAppendSlots = Math.max(0, MAX_QUIZ_QUESTIONS - existingQuestionCount)
  const incomingCount = preview?.questions?.length || 0
  const effectiveApplyCount = applyMode === 'append'
    ? Math.min(incomingCount, remainingAppendSlots)
    : Math.min(incomingCount, MAX_QUIZ_QUESTIONS)
  const canApplyMeta = Boolean(
    (preview?.suggestedTitle && !hasExistingTitle)
    || (preview?.suggestedDescription && !hasExistingDescription),
  )

  function handleSelectFile(file) {
    if (!file) return
    const validationError = validateDocxFile(file)
    if (validationError) {
      setSelectedFile(null)
      setPreview(null)
      setError(validationError)
      return
    }
    setSelectedFile(file)
    setPreview(null)
    setError('')
  }

  async function handleParse() {
    const validationError = validateDocxFile(selectedFile)
    if (validationError) {
      setError(validationError)
      return
    }
    setError('')
    setParsing(true)
    try {
      const response = await importQuizFromDocx(selectedFile)
      setPreview(response.result || null)
    } catch (err) {
      setPreview(null)
      setError(err?.message || 'Không thể đọc tệp Word. Vui lòng kiểm tra lại định dạng.')
    } finally {
      setParsing(false)
    }
  }

  async function handleDownloadTemplate() {
    setDownloadingTemplate(true)
    setError('')
    try {
      const blob = await downloadQuizImportTemplate()
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = 'edushare-quiz-template.docx'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (err) {
      setError(err?.message || 'Không thể tải tệp mẫu. Vui lòng thử lại.')
    } finally {
      setDownloadingTemplate(false)
    }
  }

  function handleConfirmApply() {
    if (!preview?.questions?.length || effectiveApplyCount <= 0) return
    const questionsToApply = preview.questions.slice(0, effectiveApplyCount)
    onApply({
      questions: questionsToApply,
      mode: applyMode,
      suggestedTitle: applySuggestedMeta && !hasExistingTitle ? preview.suggestedTitle : '',
      suggestedDescription: applySuggestedMeta && !hasExistingDescription ? preview.suggestedDescription : '',
      truncatedByAppendLimit: applyMode === 'append' ? incomingCount - effectiveApplyCount : 0,
    })
  }

  function handleResetFile() {
    setSelectedFile(null)
    setPreview(null)
    setError('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div
      className="quiz-import-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !parsing) {
          onClose()
        }
      }}
    >
      <div
        className="quiz-dialog quiz-dialog--import"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
      >
        <div className="quiz-import-header">
          <div>
            <h2 id={headingId}>Nhập câu hỏi từ tệp Word (.docx)</h2>
            <p>
              Tải tệp câu hỏi soạn theo mẫu để hệ thống nhận diện tự động và đổ vào trình soạn thảo.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="quiz-icon-btn"
            aria-label="Đóng hộp thoại nhập tệp Word"
            disabled={parsing}
            onClick={onClose}
          >
            <LibraryIcon name="close" size={16} />
          </button>
        </div>

        <div className="quiz-import-toolbar">
          <button
            type="button"
            className="library-button"
            disabled={downloadingTemplate}
            onClick={handleDownloadTemplate}
          >
            <LibraryIcon name="download" size={15} />
            <span>{downloadingTemplate ? 'Đang tải tệp mẫu…' : 'Tải tệp mẫu (.docx)'}</span>
          </button>
          <span className="quiz-import-hint">
            Hỗ trợ .docx tối đa 5 MB, nhận tối đa 100 câu hỏi.
          </span>
        </div>

        <details className="quiz-import-guide">
          <summary>Xem nhanh quy tắc soạn câu hỏi trong Word</summary>
          <div className="quiz-import-guide__body">
            <ul>
              <li>Bắt đầu mỗi câu bằng <code>Câu 1:</code>, <code>Câu 2.</code> hoặc <code>Question 1:</code>.</li>
              <li>Liệt kê từ 2 đến 6 đáp án theo dạng <code>A.</code>, <code>B.</code>, <code>C.</code>, <code>D.</code>.</li>
              <li>Đánh dấu đáp án đúng bằng dòng <code>Đáp án: B</code> (hoặc <code>Đáp án: A, C</code> với nhiều đáp án), hoặc đặt dấu <code>*</code> trước đáp án (<code>*A.</code>).</li>
              <li>Câu có 2 lựa chọn <code>Đúng</code> / <code>Sai</code> sẽ tự nhận diện là dạng Đúng / Sai.</li>
            </ul>
            <pre className="quiz-import-code">{TEMPLATE_SNIPPET}</pre>
          </div>
        </details>

        {error && (
          <div className="quiz-alert quiz-alert--error" role="alert">
            {error}
          </div>
        )}

        <div
          className={`quiz-import-dropzone${dragging ? ' quiz-import-dropzone--dragging' : ''}`}
          onDragOver={(event) => {
            event.preventDefault()
            if (!parsing) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            if (parsing) return
            const dropped = event.dataTransfer?.files?.[0]
            if (dropped) handleSelectFile(dropped)
          }}
        >
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            disabled={parsing}
            onChange={(event) => {
              const chosen = event.target.files?.[0]
              handleSelectFile(chosen)
            }}
          />
          <div className="quiz-import-dropzone__content">
            <LibraryIcon name="document" size={22} />
            {selectedFile ? (
              <div className="quiz-import-file-meta">
                <strong>{selectedFile.name}</strong>
                <span>{formatFileSize(selectedFile.size)}</span>
              </div>
            ) : (
              <div className="quiz-import-file-meta">
                <strong>Kéo thả tệp .docx vào đây hoặc chọn từ máy</strong>
                <span>Tệp chỉ dùng để đọc câu hỏi, không lưu trữ trên máy chủ.</span>
              </div>
            )}
          </div>
          <div className="quiz-import-dropzone__actions">
            <label htmlFor={fileInputId} className="library-button">
              {selectedFile ? 'Chọn tệp khác' : 'Chọn tệp .docx'}
            </label>
            {selectedFile && !parsing && (
              <button
                type="button"
                className="library-button"
                onClick={handleResetFile}
              >
                Xóa chọn
              </button>
            )}
            <button
              type="button"
              className="library-button library-button--primary"
              disabled={!selectedFile || parsing}
              onClick={handleParse}
            >
              {parsing ? 'Đang đọc tệp…' : 'Đọc tệp và xem trước'}
            </button>
          </div>
        </div>

        {preview && (
          <div className="quiz-import-result" aria-live="polite">
            <div className="quiz-import-summary">
              <span>Phát hiện <strong>{preview.totalDetected}</strong> câu</span>
              <span>Hợp lệ <strong>{preview.importedCount}</strong> câu</span>
              {preview.skippedCount > 0 && (
                <span className="quiz-import-summary__warn">
                  Bỏ qua <strong>{preview.skippedCount}</strong> câu
                </span>
              )}
            </div>

            {preview.warnings?.length > 0 && (
              <div className="quiz-import-warnings" role="status">
                <strong>Lưu ý và câu cần kiểm tra ({preview.warnings.length})</strong>
                <ul>
                  {preview.warnings.map((item, idx) => (
                    <li key={`${item.questionLabel}-${idx}`}>
                      <strong>{item.questionLabel}:</strong> {item.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {incomingCount > 0 && (
              <>
                {canApplyMeta && (
                  <label className="quiz-checkbox-row">
                    <input
                      type="checkbox"
                      checked={applySuggestedMeta}
                      onChange={(event) => setApplySuggestedMeta(event.target.checked)}
                    />
                    <span>
                      Điền sẵn tiêu đề / mô tả gợi ý từ tệp vào các ô đang trống
                    </span>
                  </label>
                )}

                {hasExistingContent && (
                  <fieldset className="quiz-import-mode-group">
                    <legend>Cách áp dụng vào danh sách hiện tại ({existingQuestionCount} câu)</legend>
                    <label className="quiz-checkbox-row">
                      <input
                        type="radio"
                        name="quiz-import-apply-mode"
                        value="append"
                        checked={applyMode === 'append'}
                        onChange={() => setApplyMode('append')}
                      />
                      <span>
                        Thêm vào cuối danh sách hiện có (còn trống {remainingAppendSlots} câu)
                      </span>
                    </label>
                    <label className="quiz-checkbox-row">
                      <input
                        type="radio"
                        name="quiz-import-apply-mode"
                        value="replace"
                        checked={applyMode === 'replace'}
                        onChange={() => setApplyMode('replace')}
                      />
                      <span>Thay thế toàn bộ câu hỏi hiện tại trong trình soạn thảo</span>
                    </label>
                  </fieldset>
                )}

                {applyMode === 'append' && incomingCount > remainingAppendSlots && (
                  <div className="quiz-alert quiz-alert--error" role="status">
                    {remainingAppendSlots === 0
                      ? 'Bộ quiz đã đạt tối đa 100 câu. Hãy chọn chế độ thay thế hoặc xóa bớt câu hỏi cũ.'
                      : `Danh sách hiện chỉ còn nhận thêm ${remainingAppendSlots} câu (giới hạn 100 câu/bộ). Hệ thống sẽ thêm ${remainingAppendSlots} câu đầu tiên.`}
                  </div>
                )}

                <div className="quiz-import-preview-list" aria-label="Xem trước câu hỏi đã đọc">
                  {preview.questions.map((question, qIndex) => (
                    <div key={qIndex} className="quiz-import-preview-item">
                      <div className="quiz-import-preview-item__top">
                        <strong>Câu {qIndex + 1}</strong>
                        <span className="quiz-import-preview-item__meta">
                          {questionTypeLabels[question.questionType] || question.questionType}
                          {question.points > 1 ? ` · Hệ số ${question.points}` : ''}
                        </span>
                      </div>
                      <p className="quiz-import-preview-item__content">{question.content}</p>
                      <ul className="quiz-import-preview-options">
                        {question.options.map((opt, optIdx) => (
                          <li
                            key={optIdx}
                            className={opt.correct ? 'quiz-import-preview-option--correct' : ''}
                          >
                            {opt.correct && <LibraryIcon name="check" size={13} />}
                            <span>
                              {String.fromCharCode(65 + optIdx)}. {opt.content}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div className="quiz-dialog__actions">
          <button
            type="button"
            className="library-button"
            disabled={parsing}
            onClick={onClose}
          >
            Hủy
          </button>
          <button
            type="button"
            className="library-button library-button--primary"
            disabled={parsing || effectiveApplyCount <= 0}
            onClick={handleConfirmApply}
          >
            {effectiveApplyCount > 0
              ? `Áp dụng ${effectiveApplyCount} câu vào trình soạn thảo`
              : 'Áp dụng vào trình soạn thảo'}
          </button>
        </div>
      </div>
    </div>
  )
}
