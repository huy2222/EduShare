import { Link } from 'react-router-dom'
import brandMark from '../assets/brand-mark.svg'

export default function PortalFooter({ authenticated = false }) {
  return (
    <footer className="utex-footer">
      <div className="utex-footer__inner">
        <div className="utex-footer__brand">
          <Link className="utex-footer__logo" to="/">
            <span className="utex-footer__mark" aria-hidden="true">
              <img src={brandMark} alt="" width="16" height="14" />
            </span>
            <span>EduShare</span>
          </Link>
          <p>
            Cộng đồng chia sẻ giáo trình, bài giảng, đề thi và đồ án học tập dành cho sinh viên.
          </p>
        </div>

        <nav className="utex-footer__links" aria-label="Liên kết nhanh cuối trang">
          <div>
            <h2>Học tập</h2>
            <ul>
              <li><Link to="/explore">Khám phá tài liệu</Link></li>
              <li><Link to="/subjects">Danh mục môn học</Link></li>
              <li><Link to="/feed">Bảng tin thảo luận</Link></li>
              <li><Link to="/upload">Tải tài liệu lên</Link></li>
            </ul>
          </div>
          <div>
            <h2>Cá nhân</h2>
            <ul>
              {authenticated ? (
                <>
                  <li><Link to="/my-documents">Tài liệu của tôi</Link></li>
                  <li><Link to="/favorites">Tài liệu yêu thích</Link></li>
                  <li><Link to="/downloads">Lịch sử tải xuống</Link></li>
                  <li><Link to="/profile">Hồ sơ và phiên đăng nhập</Link></li>
                </>
              ) : (
                <>
                  <li><Link to="/login">Truy cập tài khoản</Link></li>
                  <li><Link to="/register">Đăng ký tài khoản</Link></li>
                  <li><Link to="/forgot-password">Khôi phục mật khẩu</Link></li>
                </>
              )}
            </ul>
          </div>
        </nav>
      </div>
      <div className="utex-footer__bar">
        <div className="utex-footer__bar-inner">
          <span>EduShare — Nền tảng học liệu cộng đồng sinh viên</span>
          <span>Mọi tài liệu được kiểm duyệt trước khi hiển thị công khai</span>
        </div>
      </div>
    </footer>
  )
}
