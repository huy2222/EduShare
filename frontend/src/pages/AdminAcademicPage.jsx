import { useState } from "react";
import Catalog from "../components/AdminCatalog";
import { catalogPermissions, hasPermission } from "../services/adminAccess";

export default function AdminAcademicPage({ currentUser }) {
  const canViewFaculties = hasPermission(
    currentUser,
    "CATALOG_VIEW",
    "CATALOG_MANAGE",
    ...catalogPermissions("FACULTY"),
  );
  const canViewMajors = hasPermission(
    currentUser,
    "CATALOG_VIEW",
    "CATALOG_MANAGE",
    ...catalogPermissions("MAJOR"),
  );
  const [tab, setTab] = useState(() => (canViewFaculties ? "faculties" : "majors"));
  const [selectedFaculty, setSelectedFaculty] = useState("");
  const activeTab =
    tab === "faculties" && !canViewFaculties && canViewMajors
      ? "majors"
      : tab === "majors" && !canViewMajors && canViewFaculties
        ? "faculties"
        : tab;
  return (
    <>
      <div
        className="admin-catalog-tabs"
        role="group"
        aria-label="Danh mục đào tạo"
      >
        <button
          aria-pressed={activeTab === "faculties"}
          disabled={!canViewFaculties}
          onClick={() => setTab("faculties")}
        >
          Khoa
        </button>
        <button
          aria-pressed={activeTab === "majors"}
          disabled={!canViewMajors}
          onClick={() => {
            setSelectedFaculty("");
            setTab("majors");
          }}
        >
          Ngành
        </button>
      </div>
      <Catalog
        key={activeTab}
        currentUser={currentUser}
        type={activeTab}
        initialFacultyId={selectedFaculty}
        onViewMajors={
          canViewMajors
            ? (id) => {
                setSelectedFaculty(id);
                setTab("majors");
              }
            : undefined
        }
      />
    </>
  );
}
