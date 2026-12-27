import { lazy, Suspense, useEffect, useRef, useState } from "react";
import useMediaQuery from "../hooks/useMediaQuery";
import { Link, NavLink, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import BrandMark from "../components/BrandMark";
import AdminAccess from "../components/AdminAccess";
import Catalog from "../components/AdminCatalog";
import { AdminIcon } from "../components/AdminUi";
import { canSeeAdminNotifications, hasPermission, sectionPermissions } from "../services/adminAccess";
import { getCurrentUser } from "../services/authApi";
import AdminAcademicPage from "./AdminAcademicPage";
import AdminDocumentsPage from "./AdminDocumentsPage";
import AdminOverviewPage from "./AdminOverviewPage";
import AdminUsersPage from "./AdminUsersPage";
import AdminPostsPage from "./AdminPostsPage";
import AdminQuizzesPage from "./AdminQuizzesPage";
import AdminReportsPage from "./AdminReportsPage";
import { adminSections } from "./adminSections";
import "../styles/admin.css";
import AdminNotificationLink from "../components/AdminNotificationLink";
import { NotificationsPage } from "./WorkspacePages";

const AdminDocumentDetailPage = lazy(() => import('./AdminDocumentDetailPage'));
const AdminPostDetailPage = lazy(() => import('./AdminPostDetailPage'));
const AdminPostReviewPage = lazy(() => import('./AdminPostReviewPage'));
const documentListUrl = (state) => state?.filters?.statusFilter
  ? `/admin/documents?status=${encodeURIComponent(state.filters.statusFilter)}` : '/admin/documents';
const postListUrl = (state) => state?.filters?.statusFilter
  ? `/admin/posts?status=${encodeURIComponent(state.filters.statusFilter)}` : '/admin/posts';

const ROLE_FALLBACK_LABELS = {
  ADMIN: "Quản trị viên",
  MODERATOR: "Kiểm duyệt viên",
  LECTURER: "Giảng viên",
  USER: "Người dùng",
};

const resolveStaffSubtitle = (user) => {
  if (Array.isArray(user?.roleDisplayNames) && user.roleDisplayNames.length > 0) {
    const staffLabels = user.roleDisplayNames.filter((label) => label !== "Người dùng");
    return (staffLabels.length ? staffLabels : user.roleDisplayNames).join(" · ");
  }
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  if (roles.includes("ADMIN")) return "Quản trị viên";
  const staffRoles = roles.filter((r) => r !== "USER");
  if (staffRoles.length) {
    return staffRoles.map((r) => ROLE_FALLBACK_LABELS[r] || r).join(" · ");
  }
  return "Cộng tác viên quản trị";
};

export default function AdminLayout({
  onLogout,
  currentUser,
  authLoading = false,
}) {
  const { section = "overview", documentId, action } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState(currentUser || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const compact = useMediaQuery("(max-width: 960px)");
  const drawer = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const collapsed = compact ? !drawerOpen : sidebarCollapsed;
  useEffect(() => {
    if (!compact) setDrawerOpen(false);
    else drawer.current?.close();
  }, [compact, location.key]);
  const [moderationNotice, setModerationNotice] = useState(null);
  const currentPath = location.pathname + location.search;
  useEffect(() => {
    setModerationNotice((current) => current?.target === currentPath ? current : null);
  }, [currentPath]);
  useEffect(() => {
    if (currentUser !== undefined) {
      setUser(currentUser);
      setLoading(authLoading);
      setError(!authLoading && !currentUser ? "login" : "");
      return;
    }
    let active = true;
    getCurrentUser()
      .then((r) => {
        if (active) setUser(r.result);
      })
      .catch((e) => {
        if (active) setError(e.status === 401 ? "login" : e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser, authLoading]);
  if (loading)
    return (
      <main className="admin-access" role="status">
        Đang kiểm tra quyền truy cập…
      </main>
    );
  if (error === "login") return <Navigate to="/login" replace />;
  const allowed = (key) =>
    hasPermission(user, ...(sectionPermissions[key] || []));
  const canSeeNotifications = canSeeAdminNotifications(user);
  const visible = Object.entries(adminSections).filter(([key]) => allowed(key));
  if (error || !visible.length)
    return (
      <main className="admin-access">
        <h1>{error || "Bạn không có quyền quản trị"}</h1>
        <Link to="/">Về trang chủ</Link>
      </main>
    );
  if (section === "moderation") return <Navigate to="/admin/documents?status=PENDING" replace />;
  if (section === "postModeration") return <Navigate to="/admin/posts?status=PENDING" replace />;
  if (
    (section === "notifications" && !canSeeNotifications) ||
    (section !== "notifications" && (!adminSections[section] || !allowed(section)))
  )
    return (
      <Navigate
        to={visible[0][0] === "overview" ? "/admin" : "/admin/" + visible[0][0]}
        replace
      />
    );
  const sidebar = (
      <aside id="admin-sidebar-nav" className="admin-sidebar">
        {compact && (
          <button type="button" className="admin-drawer-close" aria-label="Đóng điều hướng quản trị"
            onClick={() => drawer.current.close()}>×</button>
        )}
        <Link className="admin-brand" to="/admin">
          <BrandMark horizontal />
          <span>Quản trị</span>
        </Link>
        <p className="admin-nav-label">Điều hướng quản trị</p>
        <nav aria-label="Quản trị">
          {visible.map(([key, label]) => (
            <NavLink
              end={key === "overview"}
              to={key === "overview" ? "/admin" : `/admin/${key}`}
              key={key}
            >
              <AdminIcon name={key} />
              {label}
            </NavLink>
          ))}
          {canSeeNotifications && <AdminNotificationLink />}
        </nav>
        <div className="admin-sidebar-bottom">
          <Link to="/change-password" state={{ fromAdmin: true }}>
            <AdminIcon name="lock" />
            Đổi mật khẩu
          </Link>
          <Link to="/">
            <AdminIcon name="arrow" />
            Về trang chủ
          </Link>
          <button onClick={onLogout}>Đăng xuất</button>
        </div>
      </aside>
  );
  return (
    <div className={`admin-app${!compact && collapsed ? " sidebar-collapsed" : ""}`}>
      <a className="skip-link" href="#admin-main-content">Chuyển đến nội dung chính</a>
      {compact ? (
        <dialog ref={drawer} className="admin-drawer" aria-label="Điều hướng quản trị"
          onClose={() => setDrawerOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) drawer.current.close();
          }}>
          {sidebar}
        </dialog>
      ) : sidebar}
      <div className="admin-workspace">
        <header className="admin-topbar">
          <button
            type="button"
            className="admin-sidebar-toggle"
            aria-expanded={!collapsed}
            aria-controls="admin-sidebar-nav"
            aria-label={
              collapsed ? "Mở thanh điều hướng" : "Ẩn thanh điều hướng"
            }
            title={
              collapsed ? "Mở thanh điều hướng" : "Ẩn thanh điều hướng"
            }
            onClick={() => {
              if (compact) {
                drawer.current.showModal();
                setDrawerOpen(true);
              } else setSidebarCollapsed((value) => !value);
            }}
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {collapsed ? (
                <>
                  <path d="M4 7h16" />
                  <path d="M4 12h16" />
                  <path d="M4 17h16" />
                </>
              ) : (
                <>
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </>
              )}
            </svg>
          </button>
          <span>Không gian quản trị</span>

          <div
            className={`admin-topbar-account${accountMenuOpen ? " is-open" : ""}`}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setAccountMenuOpen(false);
              }
            }}
          >
            <button
              type="button"
              className="admin-topbar-account__trigger"
              aria-expanded={accountMenuOpen}
              aria-controls="admin-account-popover"
              aria-label="Mở trình đơn tài khoản quản trị"
              onClick={() => setAccountMenuOpen((open) => !open)}
            >
              <span className="admin-avatar">
                {(user.fullName || "A").slice(0, 1)}
              </span>
              <span className="admin-topbar-account__info">
                <b>{user.fullName || "Quản trị viên"}</b>
                <small>{resolveStaffSubtitle(user)}</small>
              </span>
              <svg
                aria-hidden="true"
                className="admin-topbar-account__chevron"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            <div id="admin-account-popover" className="admin-topbar-account__popover">
              <Link to="/profile" onClick={() => setAccountMenuOpen(false)}>
                Hồ sơ cá nhân
              </Link>
              <Link
                to="/change-password"
                state={{ fromAdmin: true }}
                onClick={() => setAccountMenuOpen(false)}
              >
                <AdminIcon name="lock" />
                Đổi mật khẩu
              </Link>
              <Link to="/" onClick={() => setAccountMenuOpen(false)}>
                Về trang chủ
              </Link>
            </div>
          </div>
        </header>
        <main id="admin-main-content" className="admin-main">
          {moderationNotice?.target === currentPath && <div className="admin-success admin-moderation-notice" role="status">
            {moderationNotice.message}{' '}
            <button type="button" aria-label="Đóng thông báo" onClick={() => setModerationNotice(null)}>×</button>
          </div>}
          {!(section === "documents" && documentId) && !(section === "posts" && documentId) && <div className="admin-heading">
            <h1>{section === "notifications" ? "Thông báo quản trị" : adminSections[section]}</h1>
          </div>}
          {section === "notifications" ? (
            <NotificationsPage admin />
          ) : section === "overview" ? (
            <AdminOverviewPage visibleSections={visible.map(([key]) => key)} />
          ) : section === "documents" && documentId && action === "review" && !hasPermission(user, 'DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT') ? (
            <Navigate to={`/admin/documents/${documentId}`} replace />
          ) : section === "documents" && documentId && action === "review" ? (
            <AdminDocumentsPage key={`review-${documentId}`} mode="review" reviewId={documentId}
              permissions={{ canApprove: hasPermission(user, 'DOCUMENT_APPROVE', 'APPROVE_DOCUMENT'), canReject: hasPermission(user, 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT'), canHide: hasPermission(user, 'DOCUMENT_HIDE', 'APPROVE_DOCUMENT') }}
              onExit={(result) => {
                const target = location.state?.returnTo || '/admin/documents';
                const listState = location.state?.listState || {};
                if (result?.notice) setModerationNotice({ message: result.notice, target });
                navigate(target, { state: target.split('?')[0] === '/admin/documents' ? listState : { listState }, replace: true });
              }} />
          ) : section === "documents" && documentId ? (
            <Suspense fallback={<div className="admin-document-detail-skeleton admin-document-detail-skeleton--header" role="status" aria-label="Đang tải trang chi tiết tài liệu" />}><AdminDocumentDetailPage key={documentId} id={documentId}
              permissions={{ canApprove: hasPermission(user, 'DOCUMENT_APPROVE', 'APPROVE_DOCUMENT'), canReject: hasPermission(user, 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT'), canHide: hasPermission(user, 'DOCUMENT_HIDE', 'APPROVE_DOCUMENT'), canDelete: hasPermission(user, 'DOCUMENT_DELETE_ANY'), canSeeReports: hasPermission(user, 'REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE') }}
              onBack={() => navigate(documentListUrl(location.state?.listState), { state: location.state?.listState || {} })}
              onReview={(id) => navigate(`/admin/documents/${id}/review`, { state: { returnTo: location.pathname, listState: location.state?.listState } })} /></Suspense>
          ) : section === "documents" ? (
            <AdminDocumentsPage key="management" mode="management"
              initialFilters={location.state?.filters || { statusFilter: new URLSearchParams(location.search).get('status') || '' }} restoreScrollY={location.state?.scrollY}
              permissions={{ canApprove: hasPermission(user, 'DOCUMENT_APPROVE', 'APPROVE_DOCUMENT'), canReject: hasPermission(user, 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT'), canHide: hasPermission(user, 'DOCUMENT_HIDE', 'APPROVE_DOCUMENT'), canDelete: hasPermission(user, 'DOCUMENT_DELETE_ANY') }}
              onStatusChange={(value) => navigate(value ? `/admin/documents?status=${encodeURIComponent(value)}` : '/admin/documents', { replace: true, state: null })}
              onOpenDetail={(id, listState) => navigate(`/admin/documents/${id}`, { state: { listState } })}
              onOpenReview={(id, listState) => navigate(`/admin/documents/${id}/review`, { state: { returnTo: location.pathname + location.search, listState } })} />
          ) : section === "posts" && documentId && action === "review" && !hasPermission(user, 'POST_APPROVE', 'POST_REJECT', 'APPROVE_POST') ? (
            <Navigate to={`/admin/posts/${documentId}`} replace />
          ) : section === "posts" && documentId && action === "review" ? (
            <Suspense fallback={<div role="status">Đang tải phiên kiểm duyệt…</div>}><AdminPostReviewPage key={documentId} id={documentId}
              permissions={{ canApprove: hasPermission(user, 'POST_APPROVE', 'APPROVE_POST'), canReject: hasPermission(user, 'POST_REJECT', 'APPROVE_POST'), canReviewDocuments: hasPermission(user, 'DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT') }}
              onExit={() => { const target = location.state?.returnTo || '/admin/posts'; navigate(target, { state: target.startsWith('/admin/posts/') ? { listState: location.state?.listState } : location.state?.listState || {}, replace: true }) }}
              onFinished={() => navigate(postListUrl(location.state?.listState), { state: location.state?.listState || {}, replace: true })} /></Suspense>
          ) : section === "posts" && documentId ? (
            <Suspense fallback={<div role="status">Đang tải chi tiết bài viết…</div>}><AdminPostDetailPage key={documentId} id={documentId}
              permissions={{ canApprove: hasPermission(user, 'POST_APPROVE', 'APPROVE_POST'), canReject: hasPermission(user, 'POST_REJECT', 'APPROVE_POST'), canHide: hasPermission(user, 'POST_HIDE', 'APPROVE_POST'), canViewDocuments: hasPermission(user, ...sectionPermissions.documents), canSeeReports: hasPermission(user, 'REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE') }}
              onBack={() => navigate(postListUrl(location.state?.listState), { state: location.state?.listState || {} })}
              onReview={(id) => navigate(`/admin/posts/${id}/review`, { state: { returnTo: location.pathname, listState: location.state?.listState } })} /></Suspense>
          ) : section === "posts" ? (
            <AdminPostsPage key="management"
              initialFilters={location.state?.filters || { statusFilter: new URLSearchParams(location.search).get('status') || '' }} restoreScrollY={location.state?.scrollY}
              permissions={{ canApprove: hasPermission(user, 'POST_APPROVE', 'APPROVE_POST'), canReject: hasPermission(user, 'POST_REJECT', 'APPROVE_POST'), canHide: hasPermission(user, 'POST_HIDE', 'APPROVE_POST') }}
              onStatusChange={(value) => navigate(value ? `/admin/posts?status=${encodeURIComponent(value)}` : '/admin/posts', { replace: true, state: null })}
              onOpenDetail={(id, listState) => navigate(`/admin/posts/${id}`, { state: { listState } })}
              onOpenReview={(id, listState) => navigate(`/admin/posts/${id}/review`, { state: { returnTo: location.pathname + location.search, listState } })} />
          ) : section === "quizzes" ? (
            <AdminQuizzesPage canHide={hasPermission(user, 'QUIZ_HIDE')} />
          ) : section === "reports" ? (
            <AdminReportsPage currentUser={user} initialReportId={documentId || null} />
          ) : section === "users" ? (
            <AdminUsersPage currentUser={user} />
          ) : section === "access" ? (
            <AdminAccess
              currentUser={user}
              selectedRoleId={documentId || null}
              onSelectRole={(id) =>
                navigate(id ? `/admin/access/${encodeURIComponent(id)}` : "/admin/access")
              }
              renderUsers={() => <AdminUsersPage currentUser={user} />}
            />
          ) : section === "faculties" ? (
            <AdminAcademicPage currentUser={user} />
          ) : (
            <Catalog key={section} type={section} currentUser={user} />
          )}
          <footer className="admin-footer">
            EduShare · Không gian quản trị
          </footer>
        </main>
      </div>
    </div>
  );
}

