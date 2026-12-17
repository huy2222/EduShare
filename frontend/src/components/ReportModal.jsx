import { useEffect, useId, useRef, useState } from 'react'
import {
  REPORT_PLACEHOLDERS_BY_TYPE,
  REPORT_REASONS_BY_TYPE,
  REPORT_TARGET_LABELS,
  submitReport,
} from '../services/reportApi'
import '../styles/report-modal.css'

export default function ReportModal({
  open,
  targetType = 'DOCUMENT',
  targetId,
  targetLabel = '',
  onClose,
  onSubmitted,
}) {
  const dialogRef = useRef(null)
  const titleId = useId()
  const descId = useId()
  const reasons = REPORT_REASONS_BY_TYPE[targetType] || REPORT_REASONS_BY_TYPE.DOCUMENT
  const [reason, setReason] = useState(reasons[0]?.value || 'INCORRECT_INFORMATION')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    setReason(reasons[0]?.value || 'INCORRECT_INFORMATION')
    setDescription('')
    setError('')
    setSubmitting(false)

    const previous = document.activeElement
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
    return () => {
      if (dialog?.open && typeof dialog.close === 'function') {
        dialog.close()
      } else if (dialog) {
        dialog.removeAttribute('open')
      }
      previous?.focus?.()
    }
  }, [open, targetType, targetId, reasons])

  if (!open) return null

  const targetTitle = REPORT_TARGET_LABELS[targetType] || 'nội dung'
  const requiresDescription = reason === 'OTHER'

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return
    const trimmed = description.trim()
    if (requiresDescription && !trimmed) {
      setError('Vui lòng nhập mô tả chi tiết khi chọn lý do khác.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const response = await submitReport({
        targetType,
        targetId,
        reason,
        description: trimmed,
      })
      onSubmitted?.(response.result)
      onClose?.()
    } catch (err) {
      if (!err.sessionExpired) {
        setError(err.message || 'Không thể gửi báo cáo. Vui lòng thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="report-modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        if (!submitting) onClose?.()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !submitting) {
          onClose?.()
        }
      }}
    >
      <header className="report-modal__header">
        <div>
          <h2 id={titleId}>Báo cáo {targetTitle}</h2>
          {targetLabel && <p className="report-modal__target">{targetLabel}</p>}
        </div>
        <button
          type="button"
          className="report-modal__close"
          aria-label="Đóng cửa sổ báo cáo"
          disabled={submitting}
          onClick={onClose}
        >
          ×
        </button>
      </header>

      <form className="report-modal__form" onSubmit={handleSubmit}>
        <div className="report-modal__body">
          <fieldset className="report-modal__fieldset" disabled={submitting}>
            <legend>Chọn lý do báo cáo</legend>
            <div className="report-modal__reasons">
              {reasons.map((item) => (
                <label
                  key={item.value}
                  className={`report-modal__reason${reason === item.value ? ' is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={item.value}
                    checked={reason === item.value}
                    onChange={() => {
                      setReason(item.value)
                      if (error) setError('')
                    }}
                  />
                  <span className="report-modal__reason-text">
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="report-modal__field">
            <label htmlFor={descId}>
              Mô tả chi tiết {requiresDescription ? '(bắt buộc)' : '(không bắt buộc)'}
            </label>
            <textarea
              id={descId}
              rows={3}
              maxLength={1000}
              disabled={submitting}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value)
                if (error) setError('')
              }}
              placeholder={
                REPORT_PLACEHOLDERS_BY_TYPE[targetType] ||
                'Nhập thông tin chi tiết để quản trị viên dễ kiểm tra…'
              }
            />
            <div className="report-modal__meta">
              <span>Quản trị viên sẽ kiểm tra dựa trên thông tin bạn cung cấp.</span>
              <span>{description.length}/1000</span>
            </div>
          </div>

          {error && (
            <p className="report-modal__error" role="alert">
              {error}
            </p>
          )}
        </div>

        <footer className="report-modal__footer">
          <button
            type="button"
            className="report-modal__button"
            disabled={submitting}
            onClick={onClose}
          >
            Hủy
          </button>
          <button
            type="submit"
            className="report-modal__button report-modal__button--submit"
            disabled={submitting || (requiresDescription && !description.trim())}
          >
            {submitting ? 'Đang gửi…' : 'Gửi báo cáo'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
