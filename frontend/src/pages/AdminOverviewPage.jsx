import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AdminIcon, formatAdminNumber } from "../components/AdminUi";
import { getOverview } from "../services/adminApi";
import { adminSections } from "./adminSections";

function Stats({ data }) {
  return (
    <div className="admin-stats">
      {[
        ["users", "Tổng người dùng"],
        ["faculties", "Khoa đào tạo"],
        ["subjects", "Môn học"],
        ["documents", "Tổng tài liệu"],
      ].map(([key, label]) => (
        <article key={key} className="admin-stat">
          <div>
            <p>{label}</p>
            <strong className="tabular-nums">{formatAdminNumber(data[key])}</strong>
          </div>
          <span className={`admin-stat-icon ${key}`} aria-hidden="true">
            <AdminIcon name={key} />
          </span>
        </article>
      ))}
    </div>
  );
}

const QUICK_LINK_META = {
  documents: "Quản lý và kiểm duyệt tài liệu",
  posts: "Quản lý và kiểm duyệt bài viết",
  quizzes: "Quản lý hiển thị các bộ câu hỏi trắc nghiệm",
  reports: "Tiếp nhận và xử lý báo cáo vi phạm từ cộng đồng",
  users: "Phân quyền và trạng thái tài khoản",
  faculties: "Quản lý khoa và các ngành trực thuộc",
  subjects: "Thêm và sắp xếp môn học theo khoa",
  access: "Thiết lập vai trò và phân bổ quyền hạn",
}

export default function AdminOverviewPage({ visibleSections = [] }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    getOverview()
      .then((r) => {
        if (active) {
          setData(r.result);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={() => setRetry((v) => v + 1)}>Thử lại</button>
      </p>
    );
  if (!data) return <p role="status">Đang tải tổng quan…</p>;
  const totalUsers = data.users || 0;
  const activeUsers = data.activeUsers || 0;
  const lockedUsers = data.lockedUsers || 0;
  const pendingUsers = Math.max(0, totalUsers - activeUsers - lockedUsers);
  const activePercent = totalUsers ? Math.round((activeUsers / totalUsers) * 100) : 0;
  const pendingPercent = totalUsers ? Math.round((pendingUsers / totalUsers) * 100) : 0;
  const lockedPercent = totalUsers ? Math.max(0, 100 - activePercent - pendingPercent) : 0;
  const quickKeys = visibleSections.length
    ? ["documents", "posts", "quizzes", "reports", "users", "faculties", "subjects", "access"].filter((key) =>
        visibleSections.includes(key),
      )
    : ["users", "faculties", "subjects"];
  const priorityActions = quickKeys.slice(0, 2);

  return (
    <>
      <section className="admin-hero-strip" aria-label="Điều hướng nhanh quản trị">
        <div>
          <h2>Trung tâm điều hành học liệu</h2>
          <p>Theo dõi nhanh quy mô học phần, tài khoản và truy cập ngay hàng chờ kiểm duyệt.</p>
        </div>
        <div className="admin-hero-strip__actions">
          {priorityActions.map((key, index) => (
            <Link
              key={key}
              to={key === 'documents' ? '/admin/documents?status=PENDING' : key === 'posts' ? '/admin/posts?status=PENDING' : `/admin/${key}`}
              className={index === 0 ? "admin-hero-pill admin-hero-pill--primary" : "admin-hero-pill"}
            >
              <AdminIcon name={key} />
              <span>{adminSections[key]}</span>
            </Link>
          ))}
        </div>
      </section>

      <Stats data={data} />

      <div className="admin-overview-grid">
        <section className="admin-panel">
          <h2>Trạng thái tài khoản</h2>
          <p className="admin-muted">
            Phân bổ tài khoản đang hoạt động, chờ xác thực và đã khoá trên toàn hệ thống
          </p>
          <div className="admin-account-summary">
            <strong>
              {activePercent}
              <small>%</small>
            </strong>
            <span>tài khoản đang hoạt động bình thường</span>
          </div>
          <div className="admin-segmented-bar" role="img" aria-label={`Hoạt động ${activePercent}%, chờ xác thực ${pendingPercent}%, đã khoá ${lockedPercent}%`}>
            <span className="is-active" style={{ width: `${activePercent}%` }} />
            <span className="is-pending" style={{ width: `${pendingPercent}%` }} />
            <span className="is-locked" style={{ width: `${lockedPercent}%` }} />
          </div>
          <div className="admin-status-list">
            <p>
              <span><i className="admin-dot is-active" aria-hidden="true" /> Đang hoạt động</span>
              <b>{formatAdminNumber(activeUsers)}</b>
            </p>
            <p>
              <span><i className="admin-dot is-pending" aria-hidden="true" /> Chờ xác thực</span>
              <b>{formatAdminNumber(pendingUsers)}</b>
            </p>
            <p>
              <span><i className="admin-dot is-locked" aria-hidden="true" /> Đã khoá / ngừng hoạt động</span>
              <b>{formatAdminNumber(lockedUsers)}</b>
            </p>
          </div>
          {(!visibleSections.length || visibleSections.includes("users")) && (
            <Link className="admin-text-link" to="/admin/users">
              Xem danh sách người dùng →
            </Link>
          )}
        </section>
        <section className="admin-panel">
          <h2>Phân hệ quản lý</h2>
          <p className="admin-muted">Truy cập trực tiếp các khu vực nghiệp vụ</p>
          {quickKeys.map((key) => (
            <Link className="admin-quick-link" key={key} to={key === 'documents' ? '/admin/documents?status=PENDING' : key === 'posts' ? '/admin/posts?status=PENDING' : `/admin/${key}`}>
              <span className={`admin-stat-icon ${key}`}>
                <AdminIcon name={key} />
              </span>
              <div>
                <b>{adminSections[key]}</b>
                <small>{QUICK_LINK_META[key]}</small>
              </div>
              <span aria-hidden="true">→</span>
            </Link>
          ))}
        </section>
      </div>
    </>
  );
}
