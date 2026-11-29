import { Link, useParams } from 'react-router-dom'
import { HomeHeader } from './HomePage'
import '../styles/public-profile.css'

const profiles = {
  'do-quoc-anh': {
    name: 'ThS. Đỗ Quốc Anh', initials: 'QA', tone: 'blue', role: 'Giảng viên · Khoa Công nghệ thông tin', faculty: 'Khoa Công nghệ thông tin', major: 'Mạng máy tính & Truyền thông', joined: 'Tham gia từ tháng 09, 2023', bio: 'Chia sẻ tài liệu và kinh nghiệm học tập môn Mạng máy tính, Hệ điều hành và các học phần nền tảng CNTT.', followers: '1.2k', following: '86', posts: 24,
    postsData: [{ id: 'qa-1', time: '2 giờ trước', subject: 'Mạng máy tính (INT1705)', text: 'Chào các bạn! Thầy gửi lại sơ đồ cấu hình phân vùng định tuyến OSPF Area 0 (Backbone) cùng bảng tổng hợp phân bổ địa chỉ IP con Subnetting để phục vụ ôn tập kiểm tra giữa kỳ tuần tới.', attachment: 'Giao_trinh_Mang_may_tinh_2026_KiemTra.pdf', reactions: 48, comments: 16 }],
  },
  'tran-minh-tri': {
    name: 'Trần Minh Trí', initials: 'MT', tone: 'orange', role: 'Sinh viên K65 · Công nghệ thông tin', faculty: 'Khoa Công nghệ thông tin', major: 'Kỹ thuật phần mềm', joined: 'Tham gia từ tháng 10, 2024', bio: 'Thích chia sẻ ghi chú, bài tập và những ví dụ dễ hiểu về lập trình hướng đối tượng.', followers: '342', following: '128', posts: 8,
    postsData: [{ id: 'mt-1', time: '4 giờ trước', subject: 'Lập trình Java OOP (INT1402)', text: 'Mình vừa tổng hợp xong bộ ghi chú về Interface, Abstract class và một số ví dụ dễ nhầm trong Java. Mọi người xem thử và góp ý giúp mình nhé!', question: 'Theo mọi người, khi nào nên ưu tiên Composition thay vì Inheritance?', reactions: 31, comments: 9 }],
  },
  'le-hoang-long': { name: 'Lê Hoàng Long', initials: 'HL', tone: 'blue', role: 'Sinh viên K65 · Công nghệ thông tin', faculty: 'Khoa Công nghệ thông tin', major: 'Mạng máy tính', joined: 'Tham gia từ tháng 09, 2024', bio: 'Đang học và trao đổi cùng các bạn về mạng máy tính.', followers: '128', following: '54', posts: 0, postsData: [] },
  'pham-huong-giang': { name: 'Phạm Hương Giang', initials: 'HG', tone: 'pink', role: 'Sinh viên K68 · Khoa học máy tính', faculty: 'Khoa Công nghệ thông tin', major: 'Khoa học máy tính', joined: 'Tham gia từ tháng 08, 2025', bio: 'Học tập, ghi chú và kết nối cùng cộng đồng EduShare.', followers: '96', following: '41', posts: 0, postsData: [] },
  'tran-bao-ngoc': { name: 'Trần Bảo Ngọc', initials: 'TN', tone: 'green', role: 'Sinh viên K67 · Công nghệ thông tin', faculty: 'Khoa Công nghệ thông tin', major: 'Công nghệ phần mềm', joined: 'Tham gia từ tháng 09, 2025', bio: 'Chia sẻ tài liệu học tập và cùng nhau tiến bộ.', followers: '74', following: '39', posts: 0, postsData: [] },
  'quang-duy': { name: 'Quang Duy', initials: 'QD', tone: 'blue', role: 'Sinh viên K66 · Công nghệ thông tin', faculty: 'Khoa Công nghệ thông tin', major: 'Hệ thống thông tin', joined: 'Tham gia từ tháng 09, 2024', bio: 'Theo dõi các thảo luận học thuật mới nhất.', followers: '68', following: '27', posts: 0, postsData: [] },
}

function Icon({ name, size = 18 }) {
  const paths = {
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    calendar: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
    globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 0 20M12 2a15.3 15.3 0 0 0 0 20" /></>,
    check: <path d="m5 12 4 4L19 6" />,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function Avatar({ profile, large = false }) {
  return <span className={`public-profile-avatar public-profile-avatar--${profile.tone}${large ? ' public-profile-avatar--large' : ''}`}>{profile.initials}</span>
}

function PublicPost({ post, profile }) {
  return <article className="public-profile-post">
    <header><Avatar profile={profile} /><div><strong>{profile.name} {profile.tone === 'blue' && <span className="public-profile-verified"><Icon name="check" size={11} /></span>}</strong><small>{post.time} · <Link to="/subjects">{post.subject}</Link></small></div><Icon name="globe" size={14} /></header>
    <p>{post.text}</p>
    {post.question && <div className="public-profile-question"><span>Q&amp;A</span><strong>{post.question}</strong></div>}
    {post.attachment && <div className="public-profile-attachment"><Icon name="file" size={20} /><div><strong>{post.attachment}</strong><small>Tài liệu đã chia sẻ trong thư viện EduShare</small></div></div>}
    <div className="public-profile-post__stats"><span>👍 ❤ {post.reactions} lượt thích</span><span>{post.comments} bình luận</span></div>
    <div className="public-profile-post__actions"><button type="button">Thích</button><button type="button">Bình luận</button><button type="button">Chia sẻ</button></div>
  </article>
}

export default function PublicProfilePage({ authenticated = false, currentUser, onLogout = () => {} }) {
  const { slug } = useParams()
  const profile = profiles[slug] || profiles['tran-minh-tri']
  return <div className="public-profile-page">
    <HomeHeader activePage="feed" authenticated={authenticated} currentUser={currentUser} onLogout={onLogout} searchInput="" onSearchChange={() => {}} onSearchSubmit={(event) => event.preventDefault()} />
    <main className="public-profile-layout">
      <section className="public-profile-main">
        <div className="public-profile-hero">
          <div className="public-profile-cover" />
          <div className="public-profile-hero__body"><Avatar large profile={profile} /><div className="public-profile-hero__identity"><h1>{profile.name} {profile.tone === 'blue' && <span className="public-profile-verified"><Icon name="check" size={13} /></span>}</h1><p>{profile.role}</p><span><Icon name="globe" size={13} /> Hồ sơ công khai</span></div><button type="button">Theo dõi</button></div>
          <nav className="public-profile-tabs"><a className="is-active" href="#posts">Bài viết</a><a href="#about">Giới thiệu</a><a href="#documents">Tài liệu đã chia sẻ</a></nav>
        </div>
        <section className="public-profile-section" id="posts"><header><div><h2>Bài viết của {profile.name}</h2><p>Các chia sẻ và thảo luận công khai</p></div><span>{profile.posts} bài viết</span></header>{profile.postsData.length ? profile.postsData.map((post) => <PublicPost key={post.id} post={post} profile={profile} />) : <div className="public-profile-empty"><Icon name="file" size={28} /><strong>Chưa có bài viết công khai</strong><span>Khi {profile.name} chia sẻ bài viết, nội dung sẽ hiển thị tại đây.</span></div>}</section>
      </section>
      <aside className="public-profile-aside">
        <section className="public-profile-card" id="about"><h2>Giới thiệu</h2><p>{profile.bio}</p><div><span><Icon name="book" size={16} /> {profile.major}</span><span><Icon name="calendar" size={16} /> {profile.joined}</span><span><Icon name="mail" size={16} /> Liên hệ qua EduShare</span></div></section>
        <section className="public-profile-card public-profile-card--stats"><h2>Hoạt động</h2><div><strong>{profile.posts}</strong><span>Bài viết</span></div><div><strong>{profile.followers}</strong><span>Người theo dõi</span></div><div><strong>{profile.following}</strong><span>Đang theo dõi</span></div></section>
        <section className="public-profile-card"><h2>Môn học quan tâm</h2><div className="public-profile-tags"><span>INT1705</span><span>INT1402</span><span>Học liệu CNTT</span></div></section>
      </aside>
    </main>
  </div>
}
