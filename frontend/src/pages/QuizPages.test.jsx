import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import QuizExplorePage from './QuizExplorePage'
import QuizEditorPage from './QuizEditorPage'
import QuizDetailPage from './QuizDetailPage'
import QuizPlayPage from './QuizPlayPage'
import QuizResultPage from './QuizResultPage'
import * as quizApi from '../services/quizApi'
import * as reportApi from '../services/reportApi'
import { getAcademicCatalog } from '../services/academicApi'
import { getPublishedDocuments } from '../services/libraryApi'

vi.mock('../services/quizApi')
vi.mock('../services/reportApi', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, submitReport: vi.fn() }
})
vi.mock('../services/academicApi')
vi.mock('../services/libraryApi')

const sharedProps = {
  authenticated: true,
  currentUser: { id: 'u1', fullName: 'Nguyễn Văn A' },
  onLogout: vi.fn(),
}

const sampleQuiz = {
  id: 'quiz-1',
  title: 'Ôn tập Java OOP',
  description: 'Câu hỏi trọng tâm chương 1-3',
  subjectId: 'subj-1',
  subjectCode: 'IT101',
  subjectName: 'Lập trình Java',
  difficulty: 'INTERMEDIATE',
  visibility: 'PUBLIC',
  status: 'PUBLISHED',
  timeLimitSeconds: 600,
  questionCount: 5,
  attemptCount: 12,
  creatorName: 'Nguyễn Văn A',
  publishedAt: '2026-12-10T10:00:00',
}

beforeEach(() => {
  vi.resetAllMocks()
  getAcademicCatalog.mockResolvedValue({
    result: [
      {
        id: 'fac-1',
        name: 'Công nghệ thông tin',
        majors: [
          {
            id: 'maj-1',
            name: 'Kỹ thuật phần mềm',
            subjects: [{ id: 'subj-1', code: 'IT101', name: 'Lập trình Java' }],
          },
        ],
      },
    ],
  })
  getPublishedDocuments.mockResolvedValue({
    result: { items: [{ id: 'doc-1', title: 'Slide OOP Java' }], total: 1 },
  })
})

it('renders quiz explore list and filters by difficulty and search query', async () => {
  quizApi.getQuizzes.mockResolvedValue({
    result: { items: [sampleQuiz], totalElements: 1, hasNext: false },
  })

  render(
    <MemoryRouter initialEntries={['/quizzes']}>
      <Routes>
        <Route path="/quizzes" element={<QuizExplorePage {...sharedProps} />} />
        <Route path="/quizzes/new" element={<h1>Tạo bộ Quiz mới</h1>} />
      </Routes>
    </MemoryRouter>,
  )

  expect(await screen.findByText('Ôn tập Java OOP')).toBeInTheDocument()
  expect(screen.getByText('5 câu')).toBeInTheDocument()
  const quizCard = screen.getByText('Ôn tập Java OOP').closest('article')
  expect(quizCard).not.toHaveTextContent('IT101')
  expect(quizCard).toHaveTextContent('Lập trình Java')

  fireEvent.change(screen.getByLabelText('Độ khó'), { target: { value: 'BASIC' } })
  fireEvent.change(screen.getByLabelText('Tìm kiếm bộ quiz'), { target: { value: 'Java' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }))

  await waitFor(() =>
    expect(quizApi.getQuizzes).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: 'Java', difficulty: 'BASIC', page: 0 }),
    ),
  )
})

it('creates and publishes a quiz with an uploaded question image', async () => {
  quizApi.uploadQuizImage.mockResolvedValue({
    result: {
      uploadReference: 'img-ref-1',
      imageUrl: '/api/quizzes/images/img-ref-1/preview',
    },
  })
  quizApi.createQuiz.mockResolvedValue({
    message: 'Đã xuất bản bộ quiz thành công.',
    result: { id: 'quiz-new' },
  })

  render(
    <MemoryRouter initialEntries={['/quizzes/new?subjectId=subj-1']}>
      <Routes>
        <Route path="/quizzes/new" element={<QuizEditorPage {...sharedProps} />} />
        <Route path="/quizzes/:id" element={<h1>Chi tiết Quiz mới</h1>} />
      </Routes>
    </MemoryRouter>,
  )

  await screen.findByLabelText('Tiêu đề bộ Quiz *')
  await waitFor(() =>
    expect(getPublishedDocuments).toHaveBeenCalledWith('', 0, { subjectId: 'subj-1', size: 24 }),
  )
  await screen.findByRole('option', { name: 'Slide OOP Java' })
  fireEvent.change(screen.getByLabelText('Tài liệu nguồn liên kết (tùy chọn)'), {
    target: { value: 'doc-1' },
  })
  fireEvent.change(screen.getByLabelText('Tiêu đề bộ Quiz *'), {
    target: { value: 'Quiz Có Hình Ảnh' },
  })

  // Switch question 1 to TRUE_FALSE
  const typeSelect = screen.getByLabelText('Loại câu hỏi 1')
  fireEvent.change(typeSelect, { target: { value: 'TRUE_FALSE' } })
  fireEvent.change(screen.getByLabelText('Nội dung câu hỏi *'), {
    target: { value: 'Biểu đồ này mô tả quan hệ kế thừa?' },
  })

  // Upload question image
  const fileInput = document.querySelector('input[type="file"]')
  const pngFile = new File(['png-bytes'], 'diagram.png', { type: 'image/png' })
  fireEvent.change(fileInput, { target: { files: [pngFile] } })

  expect(await screen.findByAltText(/Hình minh họa/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Xuất bản ngay' }))

  await waitFor(() =>
    expect(quizApi.createQuiz).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Quiz Có Hình Ảnh',
        subjectId: 'subj-1',
        sourceDocumentId: 'doc-1',
        publish: true,
        questions: [
          expect.objectContaining({
            questionType: 'TRUE_FALSE',
            content: 'Biểu đồ này mô tả quan hệ kế thừa?',
            imageUploadId: 'img-ref-1',
          }),
        ],
      }),
    ),
  )
  expect(await screen.findByText('Chi tiết Quiz mới')).toBeInTheDocument()
})

it('checks answers in practice mode and submits attempt to result page', async () => {
  quizApi.getQuizAttempt.mockResolvedValue({
    result: {
      status: 'IN_PROGRESS',
      play: {
        attemptId: 'att-1',
        quizId: 'quiz-1',
        quizTitle: 'Ôn tập Java OOP',
        subjectCode: 'IT101',
        subjectName: 'Lập trình Java',
        mode: 'PRACTICE',
        status: 'IN_PROGRESS',
        startedAt: '2026-12-11T10:00:00',
        questions: [
          {
            questionId: 'q1',
            orderIndex: 0,
            questionType: 'SINGLE_CHOICE',
            content: 'Từ khóa kế thừa trong Java?',
            points: 1,
            options: [
              { id: 'opt-1', content: 'extends' },
              { id: 'opt-2', content: 'implements' },
            ],
            selectedOptionIds: [],
            flagged: false,
            checked: false,
          },
        ],
      },
    },
  })
  quizApi.saveQuizAnswer.mockResolvedValue({ result: null })
  quizApi.checkQuizAnswer.mockResolvedValue({
    result: {
      questionId: 'q1',
      selectedOptionIds: ['opt-1'],
      correctOptionIds: ['opt-1'],
      isCorrect: true,
      pointsEarned: 1,
      explanation: 'Java dùng từ khóa extends.',
    },
  })
  quizApi.submitQuizAttempt.mockResolvedValue({
    result: { attemptId: 'att-1' },
  })

  render(
    <MemoryRouter initialEntries={['/quizzes/quiz-1/play?attemptId=att-1']}>
      <Routes>
        <Route path="/quizzes/:id/play" element={<QuizPlayPage {...sharedProps} />} />
        <Route path="/quizzes/attempts/:attemptId" element={<h1>Trang kết quả</h1>} />
      </Routes>
    </MemoryRouter>,
  )

  await screen.findByText('Từ khóa kế thừa trong Java?')
  fireEvent.click(screen.getByRole('button', { name: 'Nộp bài' }))
  expect(screen.getByRole('dialog', { name: 'Xác nhận nộp bài' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Làm tiếp' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(quizApi.submitQuizAttempt).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('radio', { name: /extends/i }))
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra đáp án' }))

  expect(await screen.findByText('Chính xác!')).toBeInTheDocument()
  expect(screen.getByText('Java dùng từ khóa extends.')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Nộp bài' }))
  expect(await screen.findByText('Trang kết quả')).toBeInTheDocument()
})

it('filters wrong questions and triggers retry wrong attempt on result page', async () => {
  quizApi.getQuizAttempt.mockResolvedValue({
    result: {
      status: 'SUBMITTED',
      result: {
        attemptId: 'att-1',
        quizId: 'quiz-1',
        quizTitle: 'Ôn tập Java OOP',
        subjectId: 'subj-1',
        subjectCode: 'IT101',
        subjectName: 'Lập trình Java',
        mode: 'EXAM',
        status: 'SUBMITTED',
        score: 1,
        maxScore: 2,
        correctCount: 1,
        wrongCount: 1,
        skippedCount: 0,
        totalQuestions: 2,
        percentage: 50,
        durationSeconds: 45,
        questions: [
          {
            questionId: 'q1',
            orderIndex: 0,
            questionType: 'SINGLE_CHOICE',
            content: 'Câu đúng',
            points: 1,
            pointsEarned: 1,
            isCorrect: true,
            skipped: false,
            explanation: 'Giải thích câu 1',
            options: [{ id: 'o1', content: 'A', correct: true, selected: true }],
          },
          {
            questionId: 'q2',
            orderIndex: 1,
            questionType: 'SINGLE_CHOICE',
            content: 'Câu sai',
            points: 1,
            pointsEarned: 0,
            isCorrect: false,
            skipped: false,
            explanation: 'Giải thích câu 2',
            options: [{ id: 'o2', content: 'B', correct: true, selected: false }],
          },
        ],
      },
    },
  })
  quizApi.startQuizAttempt.mockResolvedValue({
    result: { attemptId: 'att-retry' },
  })

  render(
    <MemoryRouter initialEntries={['/quizzes/attempts/att-1']}>
      <Routes>
        <Route path="/quizzes/attempts/:attemptId" element={<QuizResultPage {...sharedProps} />} />
        <Route path="/quizzes/:id/play" element={<h1>Màn hình làm lại</h1>} />
      </Routes>
    </MemoryRouter>,
  )

  await screen.findByText('Câu đúng')
  expect(screen.getByText('Câu sai')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Câu sai / Bỏ qua (1)' }))
  expect(screen.queryByText('Câu đúng')).not.toBeInTheDocument()
  expect(screen.getByText('Câu sai')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Làm lại câu sai (1)' }))
  await waitFor(() =>
    expect(quizApi.startQuizAttempt).toHaveBeenCalledWith('quiz-1', {
      mode: 'EXAM',
      retryWrongOfAttemptId: 'att-1',
    }),
  )
  expect(await screen.findByText('Màn hình làm lại')).toBeInTheDocument()
})

it('allows non-owner learner to report a published quiz via ReportModal', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  quizApi.getQuizDetail.mockResolvedValue({
    result: {
      quiz: sampleQuiz,
      shuffleQuestions: false,
      shuffleOptions: false,
      isOwner: false,
      canEdit: false,
      reported: false,
      recentAttempts: [],
    },
  })
  reportApi.submitReport.mockResolvedValue({ result: { id: 'rep-quiz-1' } })

  render(
    <MemoryRouter initialEntries={['/quizzes/quiz-1']}>
      <Routes>
        <Route path="/quizzes/:id" element={<QuizDetailPage {...sharedProps} />} />
      </Routes>
    </MemoryRouter>,
  )

  const reportBtn = await screen.findByRole('button', { name: 'Báo cáo quiz' })
  fireEvent.click(reportBtn)

  expect(await screen.findByRole('heading', { name: 'Báo cáo bộ quiz' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))

  await waitFor(() =>
    expect(reportApi.submitReport).toHaveBeenCalledWith({
      targetType: 'QUIZ',
      targetId: 'quiz-1',
      reason: 'INCORRECT_INFORMATION',
      description: '',
    }),
  )
  expect(await screen.findByRole('button', { name: 'Đã báo cáo quiz' })).toBeDisabled()
})
