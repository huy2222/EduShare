import { useState } from 'react'
import { Modal } from './AdminUi'
import { moderateDocument, moderatePost } from '../services/adminApi'

export default function AdminVisibilityAction({ kind, item, hidden, disabled, onSuccess }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const noun = kind === 'post' ? 'bài viết' : 'tài liệu'
  const label = hidden ? 'Khôi phục hiển thị' : `Ẩn ${noun}`
  const close = () => { if (!busy) { setOpen(false); setReason(''); setError('') } }

  const submit = async (event) => {
    event.preventDefault()
    if (busy || !reason.trim()) return
    setBusy(true)
    setError('')
    try {
      const action = hidden ? 'RESTORED' : 'HIDDEN'
      if (kind === 'post') await moderatePost(item.id, action, reason.trim(), item.versionId)
      else await moderateDocument(item.id, action, reason.trim())
      setOpen(false)
      setReason('')
      onSuccess?.(`Đã ${hidden ? 'khôi phục hiển thị' : 'ẩn'} ${noun}.`)
    } catch (failure) {
      setError(failure.message || `Không thể ${hidden ? 'khôi phục' : 'ẩn'} ${noun}. Vui lòng thử lại.`)
    } finally { setBusy(false) }
  }

  return <>
    <button type="button" className={`moderation-action ${hidden ? 'is-restore' : 'is-hide'}`} disabled={disabled || busy}
      onClick={() => setOpen(true)}>{label}</button>
    {open && <Modal title={label} onClose={close} busy={busy}>
      <form className="admin-visibility-form" onSubmit={submit}>
        <p>{hidden ? `Khôi phục sẽ hiển thị lại ${noun} cho người dùng.` : `${kind === 'post' ? 'Bài viết' : 'Tài liệu'} sẽ không còn hiển thị công khai.`} Lý do được lưu vào lịch sử quản trị.</p>
        {item.title && <strong>{item.title}</strong>}
        <label>Lý do {hidden ? 'khôi phục' : 'ẩn'}
          <textarea value={reason} maxLength={1000} required disabled={busy}
            onChange={(event) => setReason(event.target.value)} />
        </label>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-modal-actions">
          <button type="button" onClick={close} disabled={busy}>Hủy</button>
          <button type="submit" className="admin-primary" disabled={busy || !reason.trim()}>
            {busy ? 'Đang xử lý…' : hidden ? 'Xác nhận khôi phục' : 'Xác nhận ẩn'}
          </button>
        </div>
      </form>
    </Modal>}
  </>
}
