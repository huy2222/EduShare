import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import PortalFooter from '../components/PortalFooter'
import PostCard from '../components/PostCard'
import ReportModal from '../components/ReportModal'
import Toast, { useToast } from '../components/Toast'
import { getPostDetail } from '../services/postApi'
import '../styles/feed.css'
import '../styles/social.css'

export default function PostDetailPage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const [post, setPost] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reportingPost, setReportingPost] = useState(null)
  const [reported, setReported] = useState(false)
  const { toast, notify, dismiss } = useToast()

  const loadPost = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await getPostDetail(id)
      setPost(response.result)
    } catch (err) {
      setError(err.message || 'Không thể tải bài viết.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadPost()
  }, [loadPost])

  return (
    <div className="feed-page">
      <HomeHeader
        activePage="feed"
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
      />

      <main id="main-content" className="post-detail-main">
        <div className="post-detail-topbar">
          <Link to="/feed" className="social-btn social-btn--ghost social-btn--sm">
            ← Quay lại Bảng tin
          </Link>
        </div>

        {loading ? (
          <div className="feed-empty" role="status">Đang tải chi tiết bài viết…</div>
        ) : error ? (
          <div className="feed-empty feed-empty--error" role="alert">
            <strong>Không thể tải bài viết</strong>
            <span>{error}</span>
            <button type="button" onClick={loadPost}>Thử lại</button>
          </div>
        ) : post && (
          <PostCard
            post={post}
            authenticated={authenticated}
            currentUser={currentUser}
            reported={reported}
            defaultShowComments
            onReport={setReportingPost}
            onNotify={(msg, isErr) => notify(msg, isErr)}
            onDeleted={() => navigate('/feed', { replace: true })}
            onUpdated={loadPost}
          />
        )}
      </main>

      <PortalFooter authenticated={authenticated} />
      <ReportModal
        open={Boolean(reportingPost)}
        targetType="POST"
        targetId={reportingPost?.id}
        targetLabel={reportingPost?.content || 'Bài viết có tệp đính kèm'}
        onClose={() => setReportingPost(null)}
        onSubmitted={() => {
          setReported(true)
          notify('Đã gửi báo cáo bài viết. Cảm ơn bạn đã góp ý.')
        }}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  )
}
