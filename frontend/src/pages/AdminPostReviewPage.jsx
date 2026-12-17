import AdminBreadcrumbs from '../components/AdminBreadcrumbs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import AiModerationPanel from '../components/AiModerationPanel'
import { Modal } from '../components/AdminUi'
import Toast, { useToast } from '../components/Toast'
import { getModerationPost, getPostAiModeration, getPostAttachmentAi,
  getPostAttachmentPreview, reanalyzePostWithAi, reanalyzePostAttachmentAi,
  getPostAttachmentContent, savePostReviewDecision, moderatePost } from '../services/adminApi'
import { postStatus } from './AdminPostsPage'
import '../styles/admin-post-detail.css'

const dateTime = (value) => value ? new Date(value).toLocaleString('vi-VN') : '—'
const decisionLabel = { ACCEPTED: 'Đã chấp nhận', REJECTED: 'Đã từ chối' }
const targetStatusLabel = { PENDING: 'Chưa kiểm duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối', HIDDEN: 'Đã ẩn' }
const riskLabel = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao', UNKNOWN: 'Chưa xác định' }
const targetFor = (document) => `DOCUMENT:${document.id}`

function ReviewSkeleton() {
  return <div className="admin-post-review-skeleton" role="status" aria-label="Đang tải phiên kiểm duyệt"><span /><div><span /><span /></div></div>
}

export default function AdminPostReviewPage({ id, onExit, onFinished, permissions = {} }) {
  const [post, setPost] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(() => window.sessionStorage.getItem(`post-review:${id}`) || 'CONTENT')
  const [aiByKey, setAiByKey] = useState({})
  const [aiError, setAiError] = useState('')
  const [previewById, setPreviewById] = useState({})
  const previewUrls = useRef([])
  const [previewError, setPreviewError] = useState('')
  const [previewRetry, setPreviewRetry] = useState(0)
  const [downloadBusy, setDownloadBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [reanalyzing, setReanalyzing] = useState(false)
  const [reasonDialog, setReasonDialog] = useState(false)
  const [reason, setReason] = useState('')
  const [confirmAction, setConfirmAction] = useState('')
  const { toast, notify, dismiss } = useToast()
  const canApprove = permissions.canApprove
  const canReject = permissions.canReject

  const refreshPost = useCallback(() => getModerationPost(id).then((response) => setPost(response.result)), [id])
  useEffect(() => {
    let active = true
    getModerationPost(id).then((response) => { if (active) { setPost(response.result); setLoading(false) } })
      .catch((failure) => { if (active) { setError(failure.message || 'Không thể mở phiên kiểm duyệt.'); setLoading(false) } })
    return () => { active = false }
  }, [id])
  useEffect(() => {
    window.sessionStorage.setItem(`post-review:${id}`, selected)
  }, [id, selected])
  useEffect(() => {
    const onFocus = () => { if (!saving) refreshPost().catch(() => {}) }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refreshPost, saving])
  useEffect(() => {
    const warn = (event) => { if (saving) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saving])
  useEffect(() => () => { previewUrls.current.forEach((url) => URL.revokeObjectURL(url)) }, [])

  const document = post?.documents?.find((item) => targetFor(item) === selected)
  const hasPost = Boolean(post)
  const documentId = document?.id
  const hasAi = Object.hasOwn(aiByKey, selected)
  const pollStatus = aiByKey[selected]?.status
  const canPreview = document?.fileType === 'PDF' || document?.previewStatus === 'AVAILABLE'
  useEffect(() => {
    if (!hasPost || hasAi) return undefined
    let active = true
    setAiError('')
    const request = selected === 'CONTENT' ? getPostAiModeration(id) :
      documentId != null ? getPostAttachmentAi(id, documentId) : Promise.resolve({ result: null })
    request.then((response) => { if (active) setAiByKey((current) => ({ ...current, [selected]: response.result || null })) })
      .catch((failure) => { if (active) { setAiError(failure.message || 'Không thể tải kết quả AI.'); setAiByKey((current) => ({ ...current, [selected]: null })) } })
    return () => { active = false }
  }, [id, hasPost, post?.versionId, selected, documentId, hasAi])
  useEffect(() => {
    if (documentId == null || !canPreview || Object.hasOwn(previewById, documentId)) return undefined
    let active = true
    setPreviewError('')
    getPostAttachmentPreview(id, documentId).then((blob) => {
      if (!blob.size) throw new Error('Bản xem trước chưa sẵn sàng.')
      const url = URL.createObjectURL(blob)
      if (!active) return URL.revokeObjectURL(url)
      previewUrls.current.push(url)
      setPreviewById((current) => ({ ...current, [documentId]: url }))
    }).catch((failure) => { if (active) setPreviewError(failure.message || 'Không thể xem tài liệu.') })
    return () => { active = false }
  }, [id, documentId, canPreview, previewById, previewRetry])

  useEffect(() => {
    if (!['PENDING', 'PROCESSING'].includes(pollStatus)) return undefined
    let active = true
    const timer = window.setInterval(() => {
      const request = selected === 'CONTENT' ? getPostAiModeration(id)
        : documentId != null ? getPostAttachmentAi(id, documentId) : Promise.resolve({ result: null })
      request.then((response) => { if (active) setAiByKey((current) => ({ ...current, [selected]: response.result || null })) })
        .catch(() => {})
    }, 5000)
    return () => { active = false; window.clearInterval(timer) }
  }, [id, selected, documentId, pollStatus])

  const decisions = useMemo(() => Object.fromEntries((post?.decisions || []).map((item) => [item.targetKey, item])), [post?.decisions])
  const allTargets = useMemo(() => ['CONTENT', ...(post?.documents || []).map(targetFor)], [post?.documents])
  const stateFor = (key) => {
    const attached = post?.documents?.find((item) => targetFor(item) === key)
    if (attached?.stale || attached?.status === 'HIDDEN') return 'STALE'
    if (attached?.status === 'REJECTED') return 'BLOCKED'
    if (attached?.reusableApproved && !attached.stale) return 'ACCEPTED'
    return decisions[key]?.decision || null
  }
  const accepted = allTargets.filter((key) => stateFor(key) === 'ACCEPTED').length
  const rejected = allTargets.filter((key) => stateFor(key) === 'REJECTED' || stateFor(key) === 'BLOCKED').length
  const unreviewed = allTargets.length - accepted - rejected
  const rejectedTargets = allTargets.filter((key) => stateFor(key) === 'REJECTED' || stateFor(key) === 'BLOCKED')
  const hasStale = allTargets.some((key) => stateFor(key) === 'STALE')
  const targetName = (key) => key === 'CONTENT' ? 'Nội dung bài viết' :
    post.documents?.find((item) => targetFor(item) === key)?.title || 'Tài liệu đính kèm'
  const currentAi = aiByKey[selected]
  const panelAi = selected === 'CONTENT' && currentAi
    ? { ...currentAi, ...(currentAi.contentResult || {}), documents: [] } : currentAi

  const save = async (decision, decisionReason = '') => {
    if (saving || !post) return
    setSaving(true)
    setError('')
    try {
      const response = await savePostReviewDecision(id, {
        postVersionId: post.versionId, targetKey: selected,
        documentVersionId: document?.documentVersionId || null,
        decision, reason: decisionReason,
      })
      setPost((current) => ({ ...current, decisions: [...(current.decisions || []).filter((item) => item.targetKey !== selected), response.result] }))
      notify(`Đã lưu quyết định cho ${targetName(selected)}.`)
      setReasonDialog(false)
      setReason('')
    } catch (failure) { setError(failure.message || 'Không thể lưu quyết định.') }
    finally { setSaving(false) }
  }
  const reanalyze = async () => {
    if (reanalyzing) return
    setReanalyzing(true)
    setAiError('')
    try {
      const response = selected === 'CONTENT' ? await reanalyzePostWithAi(id)
        : await reanalyzePostAttachmentAi(id, document.id)
      setAiByKey((current) => ({ ...current, [selected]: response.result || null }))
    } catch (failure) { setAiError(failure.message || 'Không thể phân tích lại.') }
    finally { setReanalyzing(false) }
  }
  const download = async () => {
    if (!document || downloadBusy) return
    setDownloadBusy(true)
    setPreviewError('')
    try {
      const blob = await getPostAttachmentContent(id, document.id)
      const url = URL.createObjectURL(blob)
      const anchor = window.document.createElement('a')
      anchor.href = url
      anchor.download = document.fileName || 'tai-lieu'
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (failure) { setPreviewError(failure.message || 'Không thể tải tài liệu.') }
    finally { setDownloadBusy(false) }
  }
  const finish = async () => {
    if (saving || !confirmAction) return
    setSaving(true)
    setError('')
    try {
      await moderatePost(id, confirmAction, '', post.versionId)
      window.sessionStorage.removeItem(`post-review:${id}`)
      onFinished?.()
    } catch (failure) { setError(failure.message || 'Không thể hoàn tất kiểm duyệt.'); setConfirmAction(''); refreshPost().catch(() => {}) }
    finally { setSaving(false) }
  }

  if (loading) return <ReviewSkeleton />
  if (error && !post) return <div className="admin-post-review-workspace"><p className="admin-error" role="alert">{error}</p><button type="button" onClick={onExit}>Quay lại</button></div>
  if (!post || post.versionStatus !== 'PENDING') return <div className="admin-post-review-workspace"><p className="admin-error" role="alert">Bài viết không còn ở trạng thái chờ duyệt.</p><button type="button" onClick={onExit}>Quay lại</button></div>
  const status = postStatus(post)
  const currentState = stateFor(selected)
  const canDecide = selected === 'CONTENT' || (document && !document.reusableApproved && !document.stale && document.status === 'PENDING')
  const aiStatus = panelAi?.status || 'Chưa phân tích'

  return <div className="admin-post-review-workspace">
    <AdminBreadcrumbs kind="post" review disabled={saving} />
    <header className="admin-post-review-workspace__header"><div className="admin-post-review-workspace__title"><h1>Kiểm duyệt bài viết</h1><span className={`moderation-pill status-${status.key}`}>{status.label}</span></div><div className="admin-post-review-workspace__summary"><strong>{allTargets.length} đối tượng cần xem xét</strong><div className="admin-post-review-workspace__counts"><span className="is-accepted"><b>{accepted}</b> Chấp nhận</span><span className="is-rejected"><b>{rejected}</b> Từ chối</span><span className="is-pending"><b>{unreviewed}</b> Chưa kiểm duyệt</span></div>{rejectedTargets.length > 0 && <small>Nguyên nhân: {rejectedTargets.map(targetName).join(', ')}</small>}{hasStale && <small>Tài liệu đã thay đổi; cần cập nhật bài viết trước khi kết thúc kiểm duyệt.</small>}</div><progress max={allTargets.length} value={accepted + rejected} aria-label="Tiến độ kiểm duyệt" /><button type="button" className="admin-primary" disabled={saving || hasStale || (rejected ? !canReject : !canApprove || unreviewed > 0)} onClick={() => setConfirmAction(rejected ? 'REJECTED' : 'APPROVED')}>{rejected ? 'Từ chối bài viết' : 'Phê duyệt bài viết'}</button></header>
    <Toast toast={toast} onDismiss={dismiss} />
    {error && <p role="alert" className="admin-error">{error}</p>}
    <nav className="admin-post-review-targets" aria-label="Chọn nội dung kiểm duyệt"><button type="button" className={selected === 'CONTENT' ? 'is-active' : ''} aria-current={selected === 'CONTENT' ? 'step' : undefined} onClick={() => setSelected('CONTENT')}><strong>Nội dung bài viết</strong><span>{decisionLabel[stateFor('CONTENT')] || 'Chưa kiểm duyệt'}</span></button>{post.documents?.map((item) => <button type="button" key={item.id} className={selected === targetFor(item) ? 'is-active' : ''} aria-current={selected === targetFor(item) ? 'step' : undefined} onClick={() => setSelected(targetFor(item))}><strong>{item.fileType || 'FILE'} · {item.title || item.fileName}</strong><span>{item.stale ? 'Đã thay đổi' : item.reusableApproved ? 'Đã duyệt trước đó' : decisionLabel[stateFor(targetFor(item))] || targetStatusLabel[item.status] || 'Chưa kiểm duyệt'}</span></button>)}</nav>
    <div className="admin-post-review-workspace__columns">
      <section className="admin-post-review-workspace__left" aria-label="Nội dung cần kiểm duyệt">
        {selected === 'CONTENT' ? <article className="admin-post-review-content"><div className="admin-post-author"><span className="admin-post-avatar">{(post.authorName || 'U')[0].toUpperCase()}</span><div><strong>{post.authorName}</strong><small>{dateTime(post.createdAt)}</small></div></div><p>{post.content || 'Bài viết không có văn bản.'}</p>{post.images?.length > 0 && <div className="admin-post-content__images">{post.images.map((image, index) => <img key={image.id} src={image.imageUrl} alt={`Ảnh đính kèm ${index + 1}`} loading="lazy" />)}</div>}</article>
          : <article className="admin-post-review-reader">{previewById[document?.id] ? <iframe title={`Xem trước ${document.title}`} src={previewById[document.id]} /> : previewError ? <p role="alert" className="admin-error">{previewError} <button type="button" onClick={() => { setPreviewError(''); setPreviewRetry((value) => value + 1) }}>Thử lại</button></p> : <div className="admin-post-empty">{document?.previewStatus === 'PENDING' || document?.previewStatus === 'CONVERTING' ? 'Bản xem trước đang được tạo.' : 'Đang mở bản xem trước hoặc định dạng chưa hỗ trợ.'}</div>}<div className="admin-post-review-reader__actions"><button type="button" onClick={download} disabled={downloadBusy}>{downloadBusy ? 'Đang tải…' : 'Tải xuống'}</button>{permissions.canReviewDocuments && <Link to={`/admin/documents/${document?.id}/review`} target="_blank" rel="noreferrer">Kiểm duyệt chuyên sâu ↗</Link>}</div></article>}
      </section>
      <aside className="admin-post-review-workspace__right" aria-label="Panel kiểm duyệt"><h2>{targetName(selected)}</h2><p>{selected === 'CONTENT' ? 'Nội dung bài viết' : 'Tài liệu đính kèm'} · {currentState === 'ACCEPTED' ? 'Đã chấp nhận' : currentState === 'REJECTED' ? 'Đã từ chối' : currentState === 'BLOCKED' ? 'Tài liệu không hợp lệ' : currentState === 'STALE' ? 'Tài liệu đã thay đổi' : 'Chưa kiểm duyệt'}</p><div className="admin-post-review-ai-meta"><span>AI: {aiStatus}</span><span>Rủi ro: {riskLabel[panelAi?.riskLevel] || 'Chưa xác định'}</span>{panelAi?.modelUsed && <span>Mô hình: {panelAi.modelUsed}</span>}{currentAi?.updatedAt && <span>Phân tích: {dateTime(currentAi.updatedAt)}</span>}</div>{aiError && <p role="alert" className="admin-error">{aiError}</p>}{!Object.hasOwn(aiByKey, selected) ? <ReviewSkeleton /> : <AiModerationPanel kind={selected === 'CONTENT' ? 'post' : 'document'} targetId={selected === 'CONTENT' ? id : document?.id} reportData={panelAi} />}{(canApprove || canReject) && <button type="button" onClick={reanalyze} disabled={reanalyzing || document?.stale}>{reanalyzing ? 'Đang phân tích…' : 'Phân tích lại đối tượng này'}</button>}{document?.stale && <p className="admin-error">Tài liệu đã thay đổi sau khi được gắn vào bài viết. Người đăng cần cập nhật bài viết trước khi duyệt.</p>}{document?.reusableApproved && <p className="admin-success">Tài liệu đã được duyệt độc lập và chưa thay đổi.</p>}{document && document.scanStatus !== 'CLEAN' && <p>Tài liệu cần quét an toàn trước khi được chấp nhận.</p>}<div className="admin-post-review-workspace__decisions"><button type="button" disabled={!canDecide || !canReject || saving} onClick={() => setReasonDialog(true)}>Từ chối</button><button type="button" className="admin-primary" disabled={!canDecide || !canApprove || saving || (document && document.scanStatus !== 'CLEAN')} onClick={() => save('ACCEPTED')}>Chấp nhận</button></div>{decisions[selected]?.reason && <p>Lý do đã lưu: {decisions[selected].reason}</p>}</aside>
    </div>
    {reasonDialog && <Modal title={`Từ chối ${targetName(selected)}`} onClose={() => setReasonDialog(false)} busy={saving}><form className="admin-post-action-form" onSubmit={(event) => { event.preventDefault(); if (reason.trim()) save('REJECTED', reason.trim()) }}><p>Đối tượng bị từ chối sẽ khiến bài viết bị từ chối khi xác nhận kết quả cuối cùng.</p><label htmlFor="post-review-reason">Lý do từ chối</label><textarea id="post-review-reason" value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} /><div><button type="button" onClick={() => setReasonDialog(false)} disabled={saving}>Hủy</button><button type="submit" disabled={saving || !reason.trim()}>Lưu quyết định</button></div></form></Modal>}
    {confirmAction && <Modal title={confirmAction === 'APPROVED' ? 'Phê duyệt bài viết' : 'Từ chối bài viết'} onClose={() => setConfirmAction('')} busy={saving}><div className="admin-post-action-form"><p>{confirmAction === 'APPROVED' ? `Xác nhận phê duyệt nội dung và ${post.documents?.length || 0} tài liệu đính kèm.` : `Xác nhận từ chối bài viết vì: ${rejectedTargets.map(targetName).join(', ')}.`}</p><div><button type="button" onClick={() => setConfirmAction('')} disabled={saving}>Hủy</button><button type="button" className="admin-primary" onClick={finish} disabled={saving}>{saving ? 'Đang lưu…' : 'Xác nhận quyết định'}</button></div></div></Modal>}
  </div>
}
