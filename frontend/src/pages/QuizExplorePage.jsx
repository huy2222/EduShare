import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import AcademicFilters from '../components/AcademicFilters'
import { BrowsePagination, BrowseStatus } from '../components/BrowseControls'
import LibraryIcon from '../components/LibraryIcon'
import LibraryLayout from '../components/LibraryLayout'
import QuizCard from '../components/QuizCard'
import useBrowseParams from '../hooks/useBrowseParams'
import useLibraryData from '../hooks/useLibraryData'
import { getAcademicCatalog } from '../services/academicApi'
import { getQuizzes } from '../services/quizApi'
import { difficultyLabels } from '../services/quizDisplay'
import '../styles/quiz.css'

export default function QuizExplorePage(props) {
  const { params, page, update } = useBrowseParams()
  const query = params.get('query') || ''
  const facultyId = params.get('facultyId') || ''
  const majorId = params.get('majorId') || ''
  const subjectId = params.get('subjectId') || ''
  const difficulty = params.get('difficulty') || ''
  const sort = params.get('sort') || 'newest'

  const [draft, setDraft] = useState(query)
  useEffect(() => setDraft(query), [query])

  const catalog = useLibraryData('academic-catalog', () => getAcademicCatalog())
  const faculties = Array.isArray(catalog.data) ? catalog.data : null

  const availableSubjects = useMemo(() => {
    if (!faculties) return []
    const byId = new Map()
    const targetFaculties = facultyId
      ? faculties.filter((f) => f.id === facultyId)
      : faculties
    targetFaculties.forEach((faculty) => {
      const targetMajors = majorId
        ? faculty.majors.filter((m) => m.id === majorId)
        : faculty.majors
      targetMajors.forEach((major) => {
        ;(major.subjects || []).forEach((subject) => {
          if (!byId.has(subject.id)) {
            byId.set(subject.id, subject)
          }
        })
      })
    })
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [faculties, facultyId, majorId])

  const resource = useLibraryData(
    `quizzes:${query}:${facultyId}:${majorId}:${subjectId}:${difficulty}:${sort}:${page}`,
    () => getQuizzes({ query, facultyId, majorId, subjectId, difficulty, sort, page, size: 9 }),
  )

  const hasFilters = Boolean(query || facultyId || majorId || subjectId || difficulty)

  return (
    <LibraryLayout
      {...props}
      activePage="quizzes"
      breadcrumbs={[{ label: 'Trắc nghiệm ôn tập' }]}
    >
      <div className="quiz-heading">
        <div>
          <h1>Kho trắc nghiệm ôn tập</h1>
          <p>Luyện tập và thi thử theo môn học, giáo trình và đề cương do sinh viên EduShare đóng góp.</p>
        </div>
        <div className="quiz-heading__actions">
          <Link className="library-button" to="/my-quizzes">
            Quiz của tôi
          </Link>
          <Link className="library-button library-button--primary" to="/quizzes/new">
            <LibraryIcon name="plus" size={16} />
            <span>Tạo bộ Quiz</span>
          </Link>
        </div>
      </div>

      <form
        className="quiz-filter-panel"
        onSubmit={(event) => {
          event.preventDefault()
          update({ query: draft.trim() })
        }}
      >
        <div className="quiz-filter-row">
          <label className="library-search">
            <span className="sr-only">Tìm kiếm bộ quiz</span>
            <LibraryIcon name="search" size={16} />
            <input
              aria-label="Tìm kiếm bộ quiz"
              type="search"
              maxLength={200}
              placeholder="Tìm tên bộ quiz, mã môn học..."
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>

          <AcademicFilters
            faculties={faculties}
            value={{ facultyId, majorId }}
            onChange={(patch) => update({ ...patch, subjectId: '' })}
          />

          <label className="library-select">
            <span className="sr-only">Môn học</span>
            <select
              aria-label="Môn học"
              disabled={!faculties}
              value={subjectId}
              onChange={(event) => update({ subjectId: event.target.value })}
            >
              <option value="">Tất cả môn học</option>
              {availableSubjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.code} · {subject.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="quiz-filter-row quiz-filter-row--secondary">
          <label className="library-select">
            <span className="sr-only">Độ khó</span>
            <select
              aria-label="Độ khó"
              value={difficulty}
              onChange={(event) => update({ difficulty: event.target.value })}
            >
              <option value="">Tất cả độ khó</option>
              {Object.entries(difficultyLabels).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </label>

          <label className="library-select">
            <span className="sr-only">Sắp xếp bộ quiz</span>
            <select
              aria-label="Sắp xếp bộ quiz"
              value={sort}
              onChange={(event) => update({ sort: event.target.value })}
            >
              <option value="newest">Mới nhất</option>
              <option value="popular">Nhiều lượt làm nhất</option>
            </select>
          </label>

          <div className="quiz-filter-actions">
            {hasFilters && (
              <button
                type="button"
                className="library-button"
                onClick={() => {
                  setDraft('')
                  update({ query: '', facultyId: '', majorId: '', subjectId: '', difficulty: '' })
                }}
              >
                Xóa bộ lọc
              </button>
            )}
            <button type="submit" className="library-button library-button--primary">
              Tìm kiếm
            </button>
          </div>
        </div>
      </form>

      <BrowseStatus
        resource={resource}
        skeletonCount={6}
        loading="Đang tải danh sách bộ quiz…"
        empty="Chưa có bộ quiz phù hợp với bộ lọc hiện tại."
        emptyAction={
          hasFilters ? (
            <button
              type="button"
              className="library-button"
              onClick={() => {
                setDraft('')
                update({ query: '', facultyId: '', majorId: '', subjectId: '', difficulty: '' })
              }}
            >
              Xóa bộ lọc
            </button>
          ) : (
            <Link className="library-button library-button--primary" to="/quizzes/new">
              Tạo bộ Quiz đầu tiên
            </Link>
          )
        }
      />

      {resource.data && resource.data.items.length > 0 && (
        <>
          <div className="quiz-grid">
            {resource.data.items.map((quiz) => (
              <QuizCard key={quiz.id} quiz={quiz} />
            ))}
          </div>
          <BrowsePagination
            page={page}
            size={9}
            total={resource.data.totalElements}
            noun="bộ quiz"
            onChange={(value) => update({ page: value })}
          />
        </>
      )}
    </LibraryLayout>
  )
}
