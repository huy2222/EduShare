import { Link } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import PortalFooter from '../components/PortalFooter'

const LEGAL_CONTENT = {
  terms: {
    title: 'Điều khoản dịch vụ',
    updated: 'Áp dụng cho cộng đồng sinh viên sử dụng EduShare',
    sections: [
      {
        heading: '1. Mục đích sử dụng',
        body: 'EduShare là nền tảng học liệu cộng đồng hỗ trợ sinh viên tìm kiếm, chia sẻ và trao đổi giáo trình, bài giảng, đề cương, đề thi và đồ án phục vụ học tập phi thương mại.',
      },
      {
        heading: '2. Trách nhiệm nội dung tải lên',
        body: 'Người dùng chỉ tải lên tài liệu hợp lệ, đúng môn học, không chứa mã độc, thông tin cá nhân nhạy cảm hoặc nội dung vi phạm bản quyền và quy định pháp luật. Mọi tài liệu công khai đều trải qua bước quét tệp và kiểm duyệt.',
      },
      {
        heading: '3. Ứng xử cộng đồng và tài khoản',
        body: 'Giữ trao đổi văn minh trong bình luận và bảng tin; bảo mật thông tin đăng nhập của bản thân và đăng xuất sau khi sử dụng thiết bị dùng chung. Tài khoản vi phạm nghiêm trọng có thể bị hạn chế hoặc tạm khóa theo quyền quản trị.',
      },
    ],
  },
  privacy: {
    title: 'Chính sách bảo mật',
    updated: 'Cách EduShare bảo vệ dữ liệu tài khoản và hoạt động học tập',
    sections: [
      {
        heading: '1. Thông tin tài khoản thu thập',
        body: 'EduShare chỉ lưu trữ thông tin cần thiết để xác thực và hiển thị hồ sơ học tập như họ tên, email sinh viên, khoa, chuyên ngành, cùng tài liệu và bài viết bạn chủ động chia sẻ.',
      },
      {
        heading: '2. Bảo mật phiên đăng nhập',
        body: 'Phiên đăng nhập được bảo vệ qua cơ chế xác thực máy chủ. Bạn có thể đăng xuất trên thiết bị đang sử dụng để kết thúc phiên đăng nhập.',
      },
      {
        heading: '3. Kiểm soát và cập nhật dữ liệu',
        body: 'Bạn có thể chỉnh sửa thông tin hồ sơ cá nhân, quản lý tài liệu đã tải lên và bài viết cá nhân trực tiếp trong không gian cá nhân của mình.',
      },
    ],
  },
}

export default function LegalPage({ type = 'terms', authenticated, currentUser, onLogout }) {
  const doc = LEGAL_CONTENT[type] || LEGAL_CONTENT.terms
  return (
    <div className="home-page">
      <HomeHeader activePage="" authenticated={authenticated} currentUser={currentUser} onLogout={onLogout} />
      <main id="main-content" className="library-main">
        <nav className="library-breadcrumb" aria-label="Đường dẫn">
          <Link to="/">Trang chủ</Link>
          <span>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{doc.title}</span>
          </span>
        </nav>

        <article className="reader-panel" style={{ maxWidth: '760px' }}>
          <h1
            style={{
              margin: '0 0 8px',
              fontFamily: 'var(--ed-font-sans)',
              fontSize: 'clamp(28px, 3vw, 34px)',
              fontWeight: 600,
              letterSpacing: '-0.02em',
            }}
          >
            {doc.title}
          </h1>
          <p style={{ margin: '0 0 24px', color: 'var(--ed-ink-muted)', fontSize: '14px' }}>
            {doc.updated}
          </p>

          <div style={{ display: 'grid', gap: '20px' }}>
            {doc.sections.map((section) => (
              <section key={section.heading}>
                <h2 style={{ margin: '0 0 8px', fontSize: '16px', fontWeight: 500 }}>
                  {section.heading}
                </h2>
                <p style={{ margin: 0, color: 'var(--ed-ink-secondary)', fontSize: '14px', lineHeight: 1.65 }}>
                  {section.body}
                </p>
              </section>
            ))}
          </div>
        </article>
      </main>
      <PortalFooter authenticated={authenticated} />
    </div>
  )
}
