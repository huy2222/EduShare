import AdminBreadcrumbs from '../components/AdminBreadcrumbs'
import { useEffect, useRef, useState } from "react";
import AiModerationPanel from "../components/AiModerationPanel";
import AdminVisibilityAction from '../components/AdminVisibilityAction';
import Toast, { useToast } from '../components/Toast';
import {
  AdminIcon,
  LoadingOverlay,
  Modal,
  Pagination,
} from "../components/AdminUi";
import '../styles/admin-document-detail.css';
import {
  getModerationDocuments,
  getModerationStats,
  getModerationDocument,
  getModerationDocumentPreview,
  exportModerationDocuments,
  moderateDocument,
} from "../services/adminApi";
import { deleteMyDocument } from "../services/documentApi";

const moderationStatusLabels = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  HIDDEN: "Đã ẩn",
  DELETED: "Đã xóa",
  ARCHIVED: "Đã lưu trữ",
};

const moderationDocumentTypeLabels = {
  LECTURE_NOTE: "Bài giảng",
  TEXTBOOK: "Giáo trình",
  COURSE_OUTLINE: "Đề cương",
  REFERENCE: "Tham khảo",
  EXAM: "Đề thi",
  SOLUTION: "Đáp án",
  ASSIGNMENT: "Bài tập",
  PROJECT: "Đồ án",
  SUMMARY: "Tóm tắt",
  OTHER: "Khác",
};

const moderationFileTypeLabels = {
  pdf: "PDF",
  doc: "Word",
  docx: "Word",
  xls: "Excel",
  xlsx: "Excel",
  ppt: "PowerPoint",
  pptx: "PowerPoint",
  txt: "TXT",
};

const moderationScanStatusLabels = {
  CLEAN: "An toàn",
  PENDING: "Đang chờ quét",
  SCANNING: "Đang quét",
  INFECTED: "Phát hiện mã độc",
  FAILED: "Quét thất bại",
};

const MODERATION_REFRESH_INTERVAL_MS = 5000;

const formatFileSize = (bytes) => {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(index ? 1 : 0)} ${units[index]}`;
};

const normalizeModerationDocument = (item) => ({
  id: item.id,
  title: item.title,
  description:
    item.description ||
    `${item.subjectCode || ""} ${item.subjectName || ""}`.trim(),
  uploader: item.uploaderName || "Chưa cập nhật",
  email: item.uploaderEmail || "—",
  faculty: item.facultyName || "—",
  major: item.majorName || "—",
  subject: item.subjectName || "—",
  subjectCode: item.subjectCode || "",
  time: item.createdAt ? new Date(item.createdAt).toLocaleString("vi-VN") : "—",
  size: formatFileSize(item.fileSize),
  scan: item.scanStatus,
  status: item.status,
  type: (item.fileType || "file").toLowerCase(),
  previewStatus: item.previewStatus || "NOT_REQUIRED",
  previewError: item.previewError || "",
  fileName: item.fileName,
  objectKey: item.objectKey,
  views: item.viewCount || 0,
  downloads: item.downloadCount || 0,
  documentType: item.documentType || "OTHER",
  raw: item,
});

export default function AdminDocumentsPage({ mode = "management", reviewId, onExit, onOpenDetail, onOpenReview, onStatusChange,
  initialFilters = {}, restoreScrollY = 0, permissions = {} }) {
  const isModeration = mode === "moderation" || mode === "review";
  const canApprove = permissions.canApprove !== false;
  const canReject = permissions.canReject !== false;
  const canHide = Boolean(permissions.canHide);
  const canDelete = Boolean(permissions.canDelete);
  const [documents, setDocuments] = useState([]);
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState("");
  const [loading, setLoading] = useState(mode !== "review");
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedDocuments = useRef(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [statsReload, setStatsReload] = useState(0);
  const [query, setQuery] = useState(initialFilters.query || "");
  const [statusFilter, setStatusFilter] = useState(
    isModeration ? "PENDING" : initialFilters.statusFilter || "",
  );
  const [typeFilter, setTypeFilter] = useState(initialFilters.typeFilter || "");
  const [periodFilter, setPeriodFilter] = useState(initialFilters.periodFilter || "");
  const [page, setPage] = useState(initialFilters.page || 0);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState([]);
  const [notice, setNotice] = useState("");
  const { toast, notify, dismiss } = useToast();
  const [detail, setDetail] = useState(null);
  const [reviewTab, setReviewTab] = useState("ai");
  const [reviewSurface, setReviewSurface] = useState("preview");
  const [reviewWidth, setReviewWidth] = useState(38);
  const [resizingReview, setResizingReview] = useState(false);
  const detailBodyRef = useRef(null);
  const resizePointerRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [rejectRequest, setRejectRequest] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [moderating, setModerating] = useState(false);
  const [busyAction, setBusyAction] = useState("");

  const listState = () => ({ filters: { query, statusFilter, typeFilter, periodFilter, page }, scrollY: window.scrollY });

  useEffect(() => {
    if (reviewId || !restoreScrollY || loading) return;
    window.scrollTo?.(0, restoreScrollY);
  }, [reviewId, restoreScrollY, loading]);

  useEffect(() => {
    if (!reviewId) return undefined;
    let active = true;
    setBusyAction("Đang mở màn hình kiểm duyệt…");
    getModerationDocument(reviewId)
      .then((response) => {
        if (!active) return;
        const next = normalizeModerationDocument(response.result);
        if (next.status !== "PENDING") throw new Error("Tài liệu này không còn ở trạng thái chờ duyệt.");
        setReviewTab("ai");
        setReviewSurface("preview");
        setDetail(next);
      })
      .catch((failure) => { if (active) setError(failure.message || "Không thể mở tài liệu."); })
      .finally(() => { if (active) setBusyAction(""); });
    return () => { active = false; };
  }, [reviewId]);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    setPreviewUrl("");
    const canLoadPreview =
      detail &&
      (detail.type === "pdf" || detail.previewStatus === "AVAILABLE");
    if (!canLoadPreview) return undefined;
    getModerationDocumentPreview(detail.id)
      .then((blob) => {
        if (!blob.size) {
          throw new Error("Bản xem trước chưa sẵn sàng.");
        }
        objectUrl = URL.createObjectURL(blob);
        if (active) setPreviewUrl(objectUrl);
      })
      .catch(
        (requestError) =>
          active &&
          setError(`Không thể tải bản xem trước: ${requestError.message}`),
      );
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [detail]);

  const detailId = detail?.id;
  const needsPreviewRefresh = detail?.type !== "pdf" &&
    ["PENDING", "CONVERTING"].includes(detail?.previewStatus);
  useEffect(() => {
    if (detailId == null || !needsPreviewRefresh) {
      return undefined;
    }

    let active = true;
    const refreshDetail = async () => {
      try {
        const response = await getModerationDocument(detailId);
        if (!active) return;
        const nextDetail = normalizeModerationDocument(response.result);
        setDetail((current) =>
          current?.id === nextDetail.id ? nextDetail : current,
        );
      } catch (requestError) {
        if (active) setError(requestError.message);
      }
    };

    const intervalId = window.setInterval(
      refreshDetail,
      MODERATION_REFRESH_INTERVAL_MS,
    );
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [detailId, needsPreviewRefresh]);

  useEffect(() => {
    if (reviewId) return undefined;
    let active = true;
    let requestInFlight = false;
    let requestController;
    let intervalId;
    let initialLoadComplete = false;

    if (hasLoadedDocuments.current) setRefreshing(true);
    if (isModeration) setSelected([]);

    const loadDocuments = ({ background = false } = {}) => {
      if (requestInFlight) return;
      requestInFlight = true;
      requestController = new AbortController();
      if (!background && !hasLoadedDocuments.current) setLoading(true);
      if (!background && hasLoadedDocuments.current) setRefreshing(true);

      getModerationDocuments({
        page,
        size: 10,
        search: query.trim(),
          status: statusFilter === "APPROVED" ? "PUBLISHED" : statusFilter === "HIDDEN" ? "HIDDEN" : "",
          versionStatus: isModeration ? "PENDING" : statusFilter === "HIDDEN" ? "" : statusFilter || "",
        fileType: typeFilter.toUpperCase(),
        createdFrom:
          periodFilter === "month"
            ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
                .toLocaleDateString("en-CA")
            : "",
      }, { signal: requestController.signal })
        .then((response) => {
          if (active) {
            hasLoadedDocuments.current = true;
            setDocuments(
              (response.result?.items || []).map(normalizeModerationDocument),
            );
            setTotal(response.result?.totalElements || 0);
            setError("");
          }
        })
        .catch((requestError) => active && setError(requestError.message))
        .finally(() => {
          requestInFlight = false;
          requestController = null;
          if (active && !background) {
            setLoading(false);
            setRefreshing(false);
          }
        });
    };

    const refreshInBackground = () => {
      if (document.visibilityState === "visible") {
        loadDocuments({ background: true });
      }
    };

    const timer = setTimeout(() => {
      loadDocuments();
      initialLoadComplete = true;
      if (isModeration) {
        intervalId = window.setInterval(
          refreshInBackground,
          MODERATION_REFRESH_INTERVAL_MS,
        );
        document.addEventListener("visibilitychange", refreshInBackground);
      }
    }, query ? 250 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
      requestController?.abort();
      if (initialLoadComplete && isModeration) {
        window.clearInterval(intervalId);
        document.removeEventListener("visibilitychange", refreshInBackground);
      }
    };
  }, [reload, page, query, statusFilter, typeFilter, periodFilter, isModeration, reviewId]);

  useEffect(() => {
    if (reviewId) return undefined;
    let active = true;
    let requestInFlight = false;
    const loadStats = () => {
      if (requestInFlight) return;
      requestInFlight = true;
      getModerationStats()
        .then((response) => {
          if (!active) return;
          setStats(response.result || null);
          setStatsError("");
        })
        .catch((requestError) => {
          if (active) setStatsError(requestError.message || "Không thể tải thống kê tài liệu.");
        })
        .finally(() => { requestInFlight = false; });
    };

    loadStats();
    let intervalId;
    if (isModeration) {
      intervalId = window.setInterval(() => {
        if (document.visibilityState === "visible") loadStats();
      }, MODERATION_REFRESH_INTERVAL_MS);
    }
    return () => {
      active = false;
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [reload, statsReload, isModeration, reviewId]);

  const visible = documents;
  const selectable = visible.filter(
    (document) => document.status === "PENDING" && document.scan === "CLEAN",
  );
  const allSelected =
    selectable.length > 0 &&
    selectable.every((item) => selected.includes(item.id));
  const formatStat = (value) =>
    value == null ? "—" : value.toLocaleString("vi-VN");

  const toggleSelected = (id) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );

  const updateStatus = async (ids, status, reason = "") => {
    if (!ids.length) return;
    setNotice("");
    setModerating(true);
    setBusyAction(
      status === "APPROVED"
        ? "Đang phê duyệt tài liệu…"
        : status === "HIDDEN"
          ? "Đang ẩn tài liệu…"
          : "Đang từ chối tài liệu…",
    );
    try {
      await Promise.all(ids.map((id) => moderateDocument(id, status, reason)));
      setSelected([]);
      setDetail(null);
      setRejectRequest(null);
      setRejectReason("");
      setRejectError("");
      const message = reviewId
        ? `${status === "APPROVED" ? "Đã phê duyệt" : "Đã từ chối"} tài liệu “${detail.title}”.`
        : (
        status === "APPROVED"
          ? "Đã duyệt tài liệu đã chọn."
          : status === "HIDDEN"
            ? "Đã ẩn tài liệu đã chọn."
            : "Đã từ chối tài liệu đã chọn."
      );
      setNotice(message);
      setReload((value) => value + 1);
      if (reviewId) onExit?.({ notice: message });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setModerating(false);
      setBusyAction("");
    }
  };

  const openRejectDialog = (ids, label, action = "REJECTED") => {
    if (!ids.length) return;
    setRejectReason("");
    setRejectError("");
    setRejectRequest({ ids, label, action });
  };

  const submitRejection = (event) => {
    event.preventDefault();
    const reason = rejectReason.trim();
    if (!reason) {
      setRejectError("Vui lòng nhập lý do từ chối tài liệu.");
      return;
    }
    updateStatus(rejectRequest.ids, rejectRequest.action, reason);
  };

  const exportReport = async () => {
    setBusyAction("Đang tạo báo cáo tài liệu…");
    try {
      const blob = await exportModerationDocuments({
        search: query.trim(), status: statusFilter === "APPROVED" ? "PUBLISHED" : statusFilter === "HIDDEN" ? "HIDDEN" : "", fileType: typeFilter.toUpperCase(),
        versionStatus: isModeration ? "PENDING" : statusFilter === "HIDDEN" ? "" : statusFilter || "",
        createdFrom: periodFilter === "month" ? new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString("en-CA") : "",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `bao-cao-tai-lieu-${new Date().toLocaleDateString("en-CA")}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(`Không thể xuất báo cáo: ${requestError.message}`);
    } finally {
      setBusyAction("");
    }
  };

  const openDocumentDetail = async (document) => {
    if (onOpenDetail && !isModeration) {
      onOpenDetail(document.id, listState());
      return;
    }
    if (onOpenReview && isModeration) {
      onOpenReview(document.id, listState());
      return;
    }
    setBusyAction(
      isModeration
        ? "Đang mở màn hình kiểm duyệt…"
        : "Đang tải chi tiết tài liệu…",
    );
    try {
      const response = await getModerationDocument(document.id);
      setReviewTab("ai");
      setReviewSurface("preview");
      setDetail(normalizeModerationDocument(response.result));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyAction("");
    }
  };

  const resizeBounds = () => {
    const body = detailBodyRef.current;
    if (!body) return null;
    const rect = body.getBoundingClientRect();
    const styles = window.getComputedStyle(body);
    const rightPadding = Number.parseFloat(styles.paddingRight) || 0;
    const leftPadding = Number.parseFloat(styles.paddingLeft) || 0;
    const width = rect.width - leftPadding - rightPadding;
    if (width <= 880) return null;
    return {
      right: rect.right - rightPadding,
      width,
      min: 360 / width * 100,
      max: Math.min(760, width - 520) / width * 100,
    };
  };

  const setReviewWidthFromPointer = (clientX) => {
    const bounds = resizeBounds();
    if (!bounds) return;
    const percent = (bounds.right - clientX - 7) / bounds.width * 100;
    setReviewWidth(Math.max(bounds.min, Math.min(bounds.max, percent)));
  };

  const startReviewResize = (event) => {
    if (event.button !== 0) return;
    resizePointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setResizingReview(true);
    setReviewWidthFromPointer(event.clientX);
    event.preventDefault();
  };

  const moveReviewResize = (event) => {
    if (resizePointerRef.current !== event.pointerId) return;
    setReviewWidthFromPointer(event.clientX);
  };

  const stopReviewResize = (event) => {
    if (resizePointerRef.current !== event.pointerId) return;
    resizePointerRef.current = null;
    setResizingReview(false);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const keyReviewResize = (event) => {
    const bounds = resizeBounds();
    if (!bounds) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const delta = event.key === "ArrowLeft" ? 3 : -3;
      setReviewWidth((current) => Math.max(bounds.min, Math.min(bounds.max, current + delta)));
    } else if (event.key === "Home") {
      setReviewWidth(bounds.min);
    } else if (event.key === "End") {
      setReviewWidth(bounds.max);
    } else {
      return;
    }
    event.preventDefault();
  };

  return (
    <div className="admin-moderation">
      <Toast toast={toast} onDismiss={dismiss} />
      {(busyAction || (loading && mode === "review")) && (
        <LoadingOverlay
          message={busyAction || "Đang tải danh sách tài liệu…"}
        />
      )}
      {mode === "review" && error && !detail && <p role="alert" className="admin-error">{error} <button type="button" onClick={onExit}>Quay lại</button></p>}
      {mode !== "review" && <>
      <div className="admin-stats">
        <article className="admin-stat">
          <div>
            <p>{isModeration ? "Chờ phê duyệt" : "Tổng tài liệu"}</p>
            <strong className="tabular-nums">{formatStat(isModeration ? stats?.pending : stats?.total)}</strong>
          </div>
          <span className="admin-stat-icon moderation" aria-hidden="true">
            <AdminIcon name="moderation" />
          </span>
        </article>
        <article className="admin-stat">
          <div>
            <p>{isModeration ? "Đã duyệt hôm nay" : "Đã duyệt"}</p>
            <strong className="tabular-nums">{formatStat(isModeration ? stats?.approvedToday : stats?.approved)}</strong>
          </div>
          <span className="admin-stat-icon subjects" aria-hidden="true">
            <AdminIcon name="documents" />
          </span>
        </article>
        <article className="admin-stat">
          <div>
            <p>{isModeration ? "Từ chối hôm nay" : "Chờ duyệt"}</p>
            <strong className="tabular-nums">{formatStat(isModeration ? stats?.rejectedToday : stats?.pending)}</strong>
          </div>
          <span className="admin-stat-icon documents" aria-hidden="true">
            <AdminIcon name="posts" />
          </span>
        </article>
        <article className="admin-stat">
          <div>
            <p>{isModeration ? "Tổng tài liệu" : "Bị từ chối"}</p>
            <strong className="tabular-nums">{formatStat(isModeration ? stats?.total : stats?.rejected)}</strong>
          </div>
          <span className="admin-stat-icon faculties" aria-hidden="true">
            <AdminIcon name="overview" />
          </span>
        </article>
      </div>
      {statsError && <p className="admin-error" role="alert">{statsError} <button type="button" onClick={() => setStatsReload((value) => value + 1)}>Thử lại</button></p>}

      <div className="admin-toolbar">
        <label className="admin-search">
          <AdminIcon name="search" />
          <input
            aria-label="Tìm kiếm tài liệu, người tải"
            placeholder="Tìm kiếm tên tài liệu, người tải…"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(0); }}
          />
        </label>
        <select
          aria-label="Lọc định dạng"
          value={typeFilter}
          onChange={(event) => { setTypeFilter(event.target.value); setPage(0); }}
        >
          <option value="">Tất cả định dạng</option>
          <option value="pdf">PDF</option>
          <option value="doc">Word (.doc)</option>
          <option value="docx">Word (.docx)</option>
          <option value="xls">Excel (.xls)</option>
          <option value="xlsx">Excel (.xlsx)</option>
          <option value="ppt">PowerPoint (.ppt)</option>
          <option value="pptx">PowerPoint (.pptx)</option>
          <option value="txt">TXT</option>
        </select>
        <select aria-label="Lọc thời gian" value={periodFilter} onChange={(event) => { setPeriodFilter(event.target.value); setPage(0); }}>
          <option value="">Mọi thời gian</option>
          <option value="month">Tháng này</option>
        </select>
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setStatusFilter("");
            onStatusChange?.("");
            setTypeFilter("");
            setPeriodFilter("");
            setPage(0);
          }}
        >
          Đặt lại
        </button>
        {!isModeration && (
          <button type="button" onClick={exportReport} disabled={!visible.length || Boolean(busyAction) || refreshing}>
            Xuất báo cáo
          </button>
        )}
        {isModeration && (
          <div className="admin-moderation-bulk-actions">
            <span className="admin-selected-count">
              {selected.length
                ? `Đã chọn ${selected.length}`
                : "Chưa chọn"}
            </span>
            <button
              type="button"
              onClick={() =>
                openRejectDialog(
                  selected,
                  `${selected.length} tài liệu đã chọn`,
                )
              }
              disabled={!selected.length || refreshing}
            >
              Từ chối
            </button>
            <button
              className="admin-primary"
              type="button"
              onClick={() => updateStatus(selected, "APPROVED")}
              disabled={!selected.length || moderating || refreshing}
            >
              Duyệt đã chọn
            </button>
          </div>
        )}
      </div>

      {!isModeration && <div className="admin-document-status-tabs" role="tablist" aria-label="Trạng thái tài liệu">
        {[["", "Tất cả", stats?.total], ["PENDING", "Chờ duyệt", stats?.pending],
          ["APPROVED", "Đã duyệt", stats?.approved], ["REJECTED", "Từ chối", stats?.rejected], ["HIDDEN", "Đã ẩn", stats?.hidden]].map(([value, label, count]) =>
          <button key={value} type="button" role="tab" aria-label={label} aria-selected={statusFilter === value}
            className={statusFilter === value ? "is-active" : ""}
            onClick={() => { setStatusFilter(value); setPage(0); onStatusChange?.(value); }}>
            {label}{count != null && <span>{formatStat(count)}</span>}
          </button>)}
      </div>}

      {notice && (
        <p className="admin-success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="admin-error" role="alert">
          {error}{" "}
          <button
            type="button"
            onClick={() => setReload((value) => value + 1)}
          >
            Thử lại
          </button>
        </p>
      )}

      <section className="admin-table-panel">
        <div className="admin-table-title">
          <h2>{isModeration ? "Hàng chờ kiểm duyệt tài liệu" : "Danh sách tài liệu"}</h2>
          <span>
            {loading ? "Đang tải…" : refreshing ? `Đang cập nhật… · ${formatStat(total)} tài liệu` : `${formatStat(total)} tài liệu`}
          </span>
        </div>
        <div className="admin-table-scroll" aria-busy={refreshing}>
          <table className={`admin-moderation-table${isModeration ? "" : " is-management"}`}>
            <thead>
              <tr>
                {isModeration && <th>
                  <input
                    aria-label="Chọn tất cả tài liệu an toàn"
                    type="checkbox"
                    checked={allSelected}
                    disabled={refreshing}
                    onChange={() =>
                      setSelected(
                        allSelected ? [] : selectable.map((item) => item.id),
                      )
                    }
                  />
                </th>}
                <th>TÀI LIỆU</th>
                <th>NGƯỜI TẢI</th>
                <th>MÔN HỌC</th>
                <th>TRẠNG THÁI</th>
                <th>NGÀY TẢI</th>
                <th>THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }, (_, index) => <tr key={`skeleton-${index}`} className="admin-document-skeleton-row">
                  {Array.from({ length: isModeration ? 7 : 6 }, (_, cell) => <td key={cell}><span className="admin-document-skeleton" /></td>)}
                </tr>)
              ) : visible.length ? (
                visible.map((document) => {
                  const canBulkApprove =
                    document.status === "PENDING" && document.scan === "CLEAN";
                  return (
                    <tr
                      key={document.id}
                      className={
                        document.scan === "INFECTED" ? "is-infected" : ""
                      }
                    >
                      {isModeration && <td>
                        <input
                          aria-label={`Chọn ${document.title}`}
                          type="checkbox"
                          checked={selected.includes(document.id)}
                          disabled={!canBulkApprove || refreshing}
                          onChange={() => toggleSelected(document.id)}
                        />
                      </td>}
                      <td>
                        <div className="moderation-document">
                          <span
                            className={`moderation-file-type-badge ${document.type}`}
                          >
                            {moderationFileTypeLabels[document.type] ||
                              document.type.toUpperCase()}
                          </span>
                          <b>{document.title}</b>
                        </div>
                      </td>
                      <td>
                        <div className="moderation-uploader">
                          <b>{document.uploader}</b>
                          <small>{document.email}</small>
                        </div>
                      </td>
                      <td className="moderation-academic-cell"><b>{document.subject}</b><small>{document.subjectCode}</small></td>
                      <td>
                        <span
                          className={`moderation-pill status-${document.status.toLowerCase()}`}
                        >
                          {moderationStatusLabels[document.status]}
                        </span>
                      </td>
                      <td>{document.time}</td>
                      <td className="admin-document-row-actions">
                        <div className="admin-row-actions">
                        <button
                          className={`moderation-action ${isModeration ? 'is-review' : 'is-detail'}`}
                          type="button"
                          onClick={() => openDocumentDetail(document)}
                          disabled={Boolean(busyAction) || refreshing}
                        >
                          {isModeration ? "Kiểm duyệt" : "Chi tiết"}
                        </button>
                        {!isModeration && document.status === "PENDING" && (canApprove || canReject) && onOpenReview &&
                          <button className="moderation-action is-review" type="button"
                            onClick={() => onOpenReview(document.id, listState())}
                            disabled={Boolean(busyAction) || refreshing}>Kiểm duyệt</button>}
                        {!isModeration && canHide && (document.raw.visibilityStatus === "PUBLISHED"
                          || (!document.raw.visibilityStatus && document.status === "APPROVED")
                          || (document.status === "HIDDEN" && document.raw.everPublished)) &&
                          <AdminVisibilityAction kind="document" item={document} hidden={document.status === "HIDDEN"}
                            disabled={Boolean(busyAction) || refreshing}
                            onSuccess={(message) => { notify(message); setReload((value) => value + 1); }} />}
                        {!isModeration && canDelete && (
                          <button
                            type="button"
                            className="moderation-action admin-danger-text"
                            disabled={Boolean(busyAction) || refreshing || deleteBusy}
                            onClick={() => setDeleteTarget(document)}
                          >
                            Xóa
                          </button>
                        )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={isModeration ? 7 : 6} className="admin-empty">
                    {refreshing ? "Đang cập nhật danh sách tài liệu…" : "Không tìm thấy tài liệu phù hợp."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={total} size={10} onChange={setPage} />
      </section>
      </>}
      {detail && (
        <div className="moderation-detail-backdrop" role="presentation">
          <section
            className="moderation-detail-screen"
            role="dialog"
            aria-modal="true"
            aria-labelledby="moderation-detail-title"
          >
            <header className="moderation-detail-header">
              <AdminBreadcrumbs kind="document" review={isModeration}
                disabled={moderating} onListClick={!reviewId ? () => setDetail(null) : undefined} />
              <h2 id="moderation-detail-title">{detail.title}</h2>
              <span
                className={`moderation-pill status-${detail.status.toLowerCase()}`}
              >
                {detail.status === "APPROVED"
                  ? "● Đã duyệt"
                  : detail.status === "REJECTED"
                    ? "● Bị chặn"
                    : "● Chờ duyệt"}
              </span>
              <button
                type="button"
                className="moderation-close-button"
                aria-label="Đóng chi tiết"
                onClick={() => { setDetail(null); onExit?.(); }}
              >
                ×
              </button>
            </header>
            {mode === 'review' && error && <p role="alert" className="admin-error">{error}</p>}
            <div className="moderation-surface-tabs" role="tablist" aria-label="Khu vực duyệt tài liệu">
              <button type="button" role="tab" aria-selected={reviewSurface === "preview"}
                className={reviewSurface === "preview" ? "is-active" : ""}
                onClick={() => setReviewSurface("preview")}>Xem tài liệu</button>
              <button type="button" role="tab" aria-selected={reviewSurface === "review"}
                className={reviewSurface === "review" ? "is-active" : ""}
                onClick={() => setReviewSurface("review")}>Khu vực xem xét</button>
            </div>
            <div ref={detailBodyRef}
              className={`moderation-detail-body${resizingReview ? " is-resizing" : ""}`}
              data-surface={reviewSurface}
              style={{ "--moderation-review-width": `${reviewWidth}%` }}>
              <main className="moderation-document-viewer">
                <div className="moderation-viewer-canvas">
                  {detail.type === "pdf" ||
                  detail.previewStatus === "AVAILABLE" ? (
                    previewUrl ? (
                      <iframe
                        title={`Xem trước ${detail.title}`}
                        src={previewUrl}
                      />
                    ) : (
                      <div className="moderation-preview-placeholder">
                        <span>…</span>
                        <b>Đang tải bản xem trước…</b>
                        <small>
                          Đang lấy bản xem trước an toàn.
                        </small>
                      </div>
                    )
                  ) : detail.previewStatus === "PENDING" ||
                    detail.previewStatus === "CONVERTING" ? (
                    <div className="moderation-preview-placeholder">
                      <span>…</span>
                      <b>Đang tạo bản xem trước PDF</b>
                      <small>
                        Đang chuyển đổi tài liệu sau khi quét mã độc.
                      </small>
                    </div>
                  ) : detail.previewStatus === "FAILED" ? (
                    <div className="moderation-preview-placeholder">
                      <span>!</span>
                      <b>Chưa tạo được bản xem trước</b>
                      <small>
                        {detail.previewError ||
                          "Vui lòng tải tệp gốc để kiểm tra."}
                      </small>
                    </div>
                  ) : (
                    <div className="moderation-preview-placeholder">
                      <span>▤</span>
                      <b>{detail.fileName}</b>
                      <small>
                        Định dạng này chưa có chế độ xem trước trong trình
                        duyệt.
                      </small>
                    </div>
                  )}
                </div>
              </main>
              <div className="moderation-resize-handle" role="separator" tabIndex={0}
                aria-label="Điều chỉnh độ rộng bản xem trước và khu vực phân tích"
                aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={Math.round(reviewWidth)}
                aria-valuetext={`Khu vực phân tích chiếm ${Math.round(reviewWidth)} phần trăm chiều rộng`}
                title="Kéo để đổi độ rộng; dùng phím mũi tên để điều chỉnh, nhấn đúp để đặt lại"
                onPointerDown={startReviewResize} onPointerMove={moveReviewResize}
                onPointerUp={stopReviewResize} onPointerCancel={stopReviewResize}
                onLostPointerCapture={stopReviewResize}
                onKeyDown={keyReviewResize} onDoubleClick={() => setReviewWidth(38)} />
              <aside className="moderation-info-column" aria-label="Khu vực xem xét">
                <div className="moderation-review-tabs" role="tablist" aria-label="Nội dung xem xét">
                  <button type="button" role="tab" id="moderation-ai-tab"
                    aria-controls="moderation-review-panel" aria-selected={reviewTab === "ai"}
                    className={reviewTab === "ai" ? "is-active" : ""}
                    onClick={() => setReviewTab("ai")}>AI phân tích</button>
                  <button type="button" role="tab" id="moderation-info-tab"
                    aria-controls="moderation-review-panel" aria-selected={reviewTab === "info"}
                    className={reviewTab === "info" ? "is-active" : ""}
                    onClick={() => setReviewTab("info")}>Thông tin tài liệu</button>
                </div>
                <div className="moderation-review-scroll" role="tabpanel"
                  id="moderation-review-panel"
                  aria-labelledby={reviewTab === "ai" ? "moderation-ai-tab" : "moderation-info-tab"}>
                  {reviewTab === "ai" ? (
                    <AiModerationPanel kind="document" targetId={detail.id} canRetry={isModeration && detail.status === "PENDING" && (canApprove || canReject)} previewUrl={previewUrl} />
                  ) : (
                    <div className="moderation-review-info">
                      <section className="moderation-info-card">
                        <h3>Thông tin tài liệu</h3>
                        <dl>
                          <dt>Tiêu đề</dt><dd>{detail.title}</dd>
                          {detail.raw?.description && <><dt>Mô tả</dt><dd>{detail.raw.description}</dd></>}
                          <dt>Loại tài liệu</dt><dd>{moderationDocumentTypeLabels[detail.documentType] || detail.documentType}</dd>
                          <dt>Môn học</dt><dd>{[detail.subjectCode, detail.subject].filter(Boolean).join(" · ") || "—"}</dd>
                          <dt>Tên tệp</dt><dd>{detail.fileName}</dd>
                          <dt>Định dạng</dt><dd><span className="moderation-file-type">▤ {detail.type.toUpperCase()}</span></dd>
                          <dt>Dung lượng</dt><dd>{detail.size}</dd>
                          <dt>Trạng thái quét</dt><dd>{moderationScanStatusLabels[detail.scan] || "Chưa rõ"}</dd>
                          <dt>Ngày tải</dt><dd>{detail.time}</dd>
                        </dl>
                      </section>
                      <section className="moderation-info-card">
                        <h3>Người tải lên</h3>
                        <dl>
                          <dt>Họ và tên</dt><dd>{detail.uploader}</dd>
                          <dt>Thư điện tử</dt><dd>{detail.email}</dd>
                          <dt>Khoa</dt><dd>{detail.faculty}</dd>
                          <dt>Ngành</dt><dd>{detail.major}</dd>
                        </dl>
                      </section>
                    </div>
                  )}
                </div>
                {isModeration && detail.status === "PENDING" && (canApprove || canReject) && (
                  <section className="moderation-info-actions" aria-label="Thao tác kiểm duyệt">
                    {canReject && <button type="button" className="moderation-reject-button"
                      onClick={() => openRejectDialog([detail.id], detail.title)}
                      disabled={moderating}>Từ chối</button>}
                    {canApprove && <button type="button" className="admin-primary moderation-approve-button"
                      onClick={() => updateStatus([detail.id], "APPROVED")}
                      disabled={detail.scan !== "CLEAN" || moderating}>Phê duyệt</button>}
                  </section>
                )}
                {isModeration && canHide && detail.status === "APPROVED" && (
                  <section className="moderation-info-actions is-single" aria-label="Thao tác kiểm duyệt">
                    <button type="button" className="moderation-reject-button"
                      onClick={() => openRejectDialog([detail.id], detail.title, "HIDDEN")}
                      disabled={moderating}>Ẩn tài liệu</button>
                  </section>
                )}
              </aside>
            </div>
          </section>
        </div>
      )}
      {rejectRequest && (
        <Modal
          title={rejectRequest.action === "HIDDEN" ? "Lý do ẩn tài liệu" : "Lý do từ chối tài liệu"}
          onClose={() => setRejectRequest(null)}
          busy={moderating}
        >
          <form className="moderation-reject-form" onSubmit={submitRejection}>
            <p>
              Bạn đang {rejectRequest.action === "HIDDEN" ? "ẩn" : "từ chối"} <strong>{rejectRequest.label}</strong>. Lý do này
              sẽ được lưu vào lịch sử kiểm duyệt.
            </p>
            <label htmlFor="moderation-reject-reason">
              Lý do từ chối <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="moderation-reject-reason"
              autoFocus
              rows="5"
              maxLength="1000"
              placeholder="Ví dụ: Nội dung không đúng môn học, tài liệu vi phạm bản quyền…"
              value={rejectReason}
              onChange={(event) => {
                setRejectReason(event.target.value);
                if (rejectError) setRejectError("");
              }}
              aria-describedby="moderation-reject-help moderation-reject-error"
              aria-invalid={Boolean(rejectError)}
            />
            <div className="moderation-reject-meta">
              <small id="moderation-reject-help">
                Nhập lý do cụ thể để người tải có thể điều chỉnh tài liệu.
              </small>
              <small>{rejectReason.length}/1000</small>
            </div>
            {rejectError && (
              <p
                className="moderation-reject-error"
                id="moderation-reject-error"
                role="alert"
              >
                {rejectError}
              </p>
            )}
            <div className="admin-modal-actions">
              <button
                type="button"
                onClick={() => setRejectRequest(null)}
                disabled={moderating}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="moderation-confirm-reject"
                disabled={moderating || !rejectReason.trim()}
              >
                {moderating ? "Đang xử lý…" : rejectRequest.action === "HIDDEN" ? "Xác nhận ẩn" : "Xác nhận từ chối"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {deleteTarget && (
        <Modal
          title="Xóa tài liệu"
          onClose={() => !deleteBusy && setDeleteTarget(null)}
          busy={deleteBusy}
        >
          <p>
            Bạn chắc chắn muốn xóa tài liệu <strong>{deleteTarget.title}</strong>? Tài liệu sẽ bị gỡ khỏi hệ thống công khai.
          </p>
          <div className="admin-modal-actions">
            <button type="button" disabled={deleteBusy} onClick={() => setDeleteTarget(null)}>
              Hủy
            </button>
            <button
              type="button"
              className="admin-danger"
              disabled={deleteBusy}
              onClick={async () => {
                setDeleteBusy(true);
                try {
                  await deleteMyDocument(deleteTarget.id);
                  setDeleteTarget(null);
                  notify("Đã xóa tài liệu.");
                  setReload((v) => v + 1);
                  setStatsReload((v) => v + 1);
                } catch (err) {
                  setError(err.message || "Không thể xóa tài liệu.");
                } finally {
                  setDeleteBusy(false);
                }
              }}
            >
              {deleteBusy ? "Đang xóa…" : "Xác nhận xóa"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
