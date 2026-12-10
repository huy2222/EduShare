import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import LibraryLayout from '../components/LibraryLayout'
import LibraryIcon from '../components/LibraryIcon'
import AcademicFilters from '../components/AcademicFilters'
import { DocumentCard } from '../components/DocumentCards'
import { BrowsePagination, BrowseStatus } from '../components/BrowseControls'
import ViewModeToggle from '../components/ViewModeToggle'
import useBrowseParams from '../hooks/useBrowseParams'
import useLibraryData from '../hooks/useLibraryData'
import { getAcademicCatalog } from '../services/academicApi'
import { getPublishedDocuments } from '../services/libraryApi'
import { documentTypes, formatDocumentNumber, getAcademicYearOptions, semesterLabels } from '../services/documentDisplay'

export default function ExplorePage(props) {
  const { params, page, update } = useBrowseParams()
  const [viewMode, setViewMode] = useState('grid')
  const filters = {
    query: params.get('query') || '',
    facultyId: params.get('facultyId') || '',
    majorId: params.get('majorId') || '',
    documentType: params.get('documentType') || '',
    fileType: params.get('fileType') || '',
    subjectId: params.get('subjectId') || '',
    semester: params.get('semester') || '',
    academicYear: params.get('academicYear') || '',
  }
  const sort = params.get('sort') || 'newest'
  const filterKey = JSON.stringify(filters)
  const [draft, setDraft] = useState(filters)
  useEffect(() => setDraft(JSON.parse(filterKey)), [filterKey])
  const catalog = useLibraryData('catalog', getAcademicCatalog)
  const resource = useLibraryData(`${filterKey}:${sort}:${page}`, () => getPublishedDocuments(filters.query, page, { ...filters, size: 6, sort }))
  const faculties = (catalog.data || []).filter((faculty) => !draft.facultyId || faculty.id === draft.facultyId)
  const availableSubjects = [...new Map(
    faculties.flatMap((faculty) => faculty.majors)
      .filter((major) => !draft.majorId || major.id === draft.majorId)
      .flatMap((major) => major.subjects)
      .map((subject) => [subject.id, subject]),
  ).values()]
  const allFaculties = catalog.data || []
  const selectedFaculty = allFaculties.find((faculty) => faculty.id === filters.facultyId)
  const selectedMajor = allFaculties
    .flatMap((faculty) => faculty.majors)
    .find((major) => major.id === filters.majorId)
  const selectedSubject = allFaculties
    .flatMap((faculty) => faculty.majors)
    .flatMap((major) => major.subjects)
    .find((subject) => subject.id === filters.subjectId)

  const secondaryCount = [filters.documentType, filters.fileType, filters.semester, filters.academicYear].filter(Boolean).length
  const [secondaryOpen, setSecondaryOpen] = useState(secondaryCount > 0)
  const hasActiveFilters = Object.values(filters).some(Boolean) || sort !== 'newest'
  const resetAllFilters = () => update(Object.fromEntries([...Object.keys(filters), 'sort'].map((key) => [key, ''])))

  const activeChips = [
    filters.query && { key: 'query', label: `Từ khóa: “${filters.query}”` },
    filters.facultyId && { key: 'facultyId', label: `Khoa: ${selectedFaculty?.name || 'Đã chọn'}`, reset: { facultyId: '', majorId: '', subjectId: '' } },
    filters.majorId && { key: 'majorId', label: `Ngành: ${selectedMajor?.name || 'Đã chọn'}`, reset: { majorId: '', subjectId: '' } },
    filters.subjectId && { key: 'subjectId', label: `Môn: ${selectedSubject ? `${selectedSubject.code} · ${selectedSubject.name}` : 'Đã chọn'}` },
    filters.documentType && { key: 'documentType', label: `Loại: ${documentTypes[filters.documentType] || filters.documentType}` },
    filters.fileType && { key: 'fileType', label: `Định dạng: ${filters.fileType}` },
    filters.semester && { key: 'semester', label: semesterLabels[filters.semester] || filters.semester },
    filters.academicYear && { key: 'academicYear', label: `Năm học: ${filters.academicYear.replace('-', '–')}` },
  ].filter(Boolean)

  return (
    <LibraryLayout {...props} activePage="explore" breadcrumbs={[{ label: 'Khám phá tài liệu' }]}>
      <div className="library-heading">
        <div>
          <h1>Khám phá tài liệu</h1>
          <p>Tìm bài giảng, đề thi, giáo trình và tài liệu học tập từ cộng đồng sinh viên</p>
          <p className="library-search-hint">
            Mẹo: Có thể tìm theo tên tài liệu, tên môn hoặc mã học phần (nhấn <kbd>/</kbd> để tìm nhanh).
          </p>
        </div>
      </div>

      <form
        className="library-filters-shell"
        onSubmit={(event) => {
          event.preventDefault()
          update({ ...draft, query: draft.query.trim() })
        }}
      >
        <div className="library-filters-primary">
          <label className="library-search">
            <LibraryIcon name="search" />
            <input
              aria-label="Tìm kiếm tài liệu"
              type="search"
              maxLength={200}
              placeholder="Tìm tài liệu, môn học hoặc mã môn"
              value={draft.query}
              onChange={(event) => setDraft({ ...draft, query: event.target.value })}
            />
          </label>
          <AcademicFilters faculties={catalog.data} value={draft} onChange={(selection) => setDraft({ ...draft, ...selection, subjectId: '' })} />
          <label className="library-select">
            <span className="sr-only">Môn học</span>
            <select aria-label="Môn học" disabled={!catalog.data} value={draft.subjectId} onChange={(event) => setDraft({ ...draft, subjectId: event.target.value })}>
              <option value="">Tất cả môn học</option>
              {draft.subjectId && !availableSubjects.some((subject) => subject.id === draft.subjectId) && <option value={draft.subjectId}>Môn học đã chọn</option>}
              {availableSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>)}
            </select>
          </label>
          <button className="library-button library-button--primary" type="submit">
            <LibraryIcon name="filter" />Lọc kết quả
          </button>
        </div>

        <div className="library-filters-secondary__bar">
          <button
            type="button"
            className="library-filters-toggle"
            aria-expanded={secondaryOpen}
            aria-controls="explore-secondary-filters"
            onClick={() => setSecondaryOpen((open) => !open)}
          >
            <span>Bộ lọc chi tiết</span>
            <span className="library-filters-toggle__meta">
              {secondaryCount > 0 ? `${secondaryCount} đang chọn` : secondaryOpen ? 'Thu gọn' : 'Mở rộng'}
            </span>
          </button>
        </div>

        <div
          id="explore-secondary-filters"
          className={`library-filters-secondary${secondaryOpen ? '' : ' library-filters-secondary--collapsed'}`}
        >
          <span className="library-filters-secondary__label">Bộ lọc chi tiết:</span>
          <label className="library-select">
            <span className="sr-only">Loại tài liệu</span>
            <select aria-label="Loại tài liệu" value={draft.documentType} onChange={(event) => setDraft({ ...draft, documentType: event.target.value })}>
              <option value="">Tất cả loại tài liệu</option>
              {Object.entries(documentTypes).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <label className="library-select">
            <span className="sr-only">Định dạng</span>
            <select aria-label="Định dạng" value={draft.fileType} onChange={(event) => setDraft({ ...draft, fileType: event.target.value })}>
              <option value="">Tất cả định dạng</option>
              {['PDF', 'DOC', 'DOCX', 'PPT', 'PPTX', 'XLS', 'XLSX'].map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label className="library-select">
            <span className="sr-only">Học kỳ</span>
            <select aria-label="Học kỳ" value={draft.semester} onChange={(event) => setDraft({ ...draft, semester: event.target.value })}>
              <option value="">Tất cả học kỳ</option>
              {Object.entries(semesterLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="library-select">
            <span className="sr-only">Năm học</span>
            <select aria-label="Năm học" value={draft.academicYear} onChange={(event) => setDraft({ ...draft, academicYear: event.target.value })}>
              <option value="">Tất cả năm học</option>
              {getAcademicYearOptions().map((year) => <option key={year} value={year}>{year.replace('-', '–')}</option>)}
            </select>
          </label>
        </div>
      </form>

      {catalog.error && (
        <p className="library-inline-error" role="alert">
          Không thể tải danh mục khoa/ngành. <button type="button" onClick={catalog.reload}>Thử lại</button>
        </p>
      )}

      {activeChips.length > 0 && (
        <div className="utex-active-filters" aria-label="Bộ lọc đang áp dụng">
          {activeChips.map((chip) => (
            <span className="utex-active-filter" key={chip.key}>
              {chip.label}
              <button
                type="button"
                aria-label={`Bỏ lọc ${chip.label}`}
                onClick={() => update(chip.reset || { [chip.key]: '' })}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="library-results-toolbar">
        <p>
          {resource.data
            ? `${formatDocumentNumber(resource.data.total)} tài liệu${filters.query ? ` cho “${filters.query}”` : ''}`
            : 'Kho tài liệu học tập'}{' '}
          {hasActiveFilters && (
            <button
              className="library-reset"
              type="button"
              onClick={resetAllFilters}
            >
              Xóa bộ lọc
            </button>
          )}
        </p>
        <div className="library-results-right">
          <label className="library-sort">
            Sắp xếp:
            <select aria-label="Sắp xếp tài liệu" value={sort} onChange={(event) => update({ sort: event.target.value })}>
              <option value="newest">Mới nhất</option>
              <option value="popular">Lượt tải nhiều nhất</option>
              <option value="rating">Đánh giá cao nhất</option>
            </select>
          </label>
          <ViewModeToggle value={viewMode} onChange={setViewMode} label="Chế độ xem tài liệu" />
        </div>
      </div>

      <BrowseStatus
        resource={resource}
        view={viewMode}
        skeletonCount={6}
        loading="Đang tìm tài liệu…"
        empty="Không tìm thấy tài liệu phù hợp. Hãy thử từ khóa hoặc bộ lọc khác."
        emptyAction={
          hasActiveFilters ? (
            <button type="button" className="library-button" onClick={resetAllFilters}>
              Xóa bộ lọc
            </button>
          ) : (
            <Link className="library-button" to="/subjects">
              Duyệt theo môn học
            </Link>
          )
        }
      />
      {resource.data && (
        <>
          <div className={`library-grid${viewMode === 'list' ? ' utex-list-view' : ''}`}>
            {resource.data.items.map((document) => <DocumentCard key={document.id} document={document} showCategory />)}
          </div>
          <BrowsePagination page={page} total={resource.data.total} onChange={(value) => update({ page: value })} />
        </>
      )}
    </LibraryLayout>
  )
}
