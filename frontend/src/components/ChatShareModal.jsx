import { useEffect, useState } from 'react'
import { getPublishedDocuments } from '../services/libraryApi'
import { getQuizzes } from '../services/quizApi'
import { difficultyLabels } from '../services/quizDisplay'

export default function ChatShareModal({ open, onClose, onSelect }) {
  const [shareTab, setShareTab] = useState('document')
  const [shareQuery, setShareQuery] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    let active = true
    const timer = window.setTimeout(async () => {
      setLoading(true)
      try {
        if (shareTab === 'document') {
          const res = await getPublishedDocuments(shareQuery.trim(), 0, { size: 12 })
          if (active) setItems(res?.result?.items || [])
        } else {
          const res = await getQuizzes({ query: shareQuery.trim(), page: 0, size: 12 })
          if (active) setItems(res?.result?.items || [])
        }
      } catch {
        if (active) setItems([])
      } finally {
        if (active) setLoading(false)
      }
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [open, shareTab, shareQuery])

  if (!open) return null

  return (
    <div className="social-modal-backdrop" role="dialog" aria-modal="true" aria-label="Chia sẻ tài liệu hoặc Quiz">
      <div className="social-modal">
        <div className="social-modal__header">
          <h2>Chia sẻ tài liệu hoặc Quiz</h2>
          <button type="button" className="social-btn social-btn--ghost social-btn--sm" onClick={onClose}>
            Đóng
          </button>
        </div>
        <div className="chat-pill-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={shareTab === 'document'}
            className={`chat-pill-tab${shareTab === 'document' ? ' is-active' : ''}`}
            onClick={() => setShareTab('document')}
          >
            Tài liệu
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={shareTab === 'quiz'}
            className={`chat-pill-tab${shareTab === 'quiz' ? ' is-active' : ''}`}
            onClick={() => setShareTab('quiz')}
          >
            Bộ Quiz
          </button>
        </div>
        <input
          type="search"
          className="chat-pill-search-input"
          style={{ marginTop: 10 }}
          placeholder={shareTab === 'document' ? 'Tìm tài liệu đã duyệt...' : 'Tìm bộ quiz công khai...'}
          value={shareQuery}
          onChange={(e) => setShareQuery(e.target.value)}
        />
        <div className="chat-picker-list">
          {loading ? (
            <div className="chat-empty-small">Đang tải danh sách...</div>
          ) : items.length === 0 ? (
            <div className="chat-empty-small">Không tìm thấy mục phù hợp.</div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="chat-picker-item"
                onClick={() => {
                  onSelect({ type: shareTab === 'document' ? 'DOCUMENT' : 'QUIZ', item })
                  onClose()
                }}
              >
                <div>
                  <div className="chat-picker-item__title">{item.title}</div>
                  <div className="chat-picker-item__meta">
                    {shareTab === 'document'
                      ? [item.subjectCode, item.subjectName, item.fileType].filter(Boolean).join(' · ')
                      : [item.subjectCode, `${item.questionCount || 0} câu`, difficultyLabels[item.difficulty] || item.difficulty].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <span className="social-btn social-btn--primary social-btn--sm">Chọn</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
