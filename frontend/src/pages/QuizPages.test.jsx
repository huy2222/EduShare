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
  expect(screen.queryByText(/Phím tắt:/i)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Xem phím tắt' }))
  expect(screen.getByRole('region', { name: 'Phím tắt làm bài' })).toBeInTheDocument()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByRole('region', { name: 'Phím tắt làm bài' })).not.toBeInTheDocument()

  // Desktop view keeps the question list sidebar visible and highlights flagged questions
  expect(screen.getByRole('complementary', { name: 'Bảng điều hướng câu hỏi' })).toBeInTheDocument()
  const flagBtn = screen.getByRole('button', { name: 'Đánh dấu' })
  expect(flagBtn).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(flagBtn)
  expect(flagBtn).toHaveAttribute('aria-pressed', 'true')
  expect(flagBtn).toHaveClass('quiz-flag-btn--active')
  expect(screen.getByRole('button', { name: /Đến câu 1, đã đánh dấu/i })).toHaveClass('quiz-nav-dot--flagged')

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
  expect(screen.getByText('5/10')).toBeInTheDocument()
  expect(screen.getByText('Điểm (thang 10)')).toBeInTheDocument()
  expect(screen.getByText('Đúng (+5 điểm)')).toBeInTheDocument()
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

it('imports questions from a .docx file into QuizEditorPage and publishes them', async () => {
  quizApi.importQuizFromDocx.mockResolvedValue({
    result: {
      suggestedTitle: 'Ôn tập OOP từ Word',
      suggestedDescription: 'Bộ câu hỏi nhập từ tệp mẫu',
      totalDetected: 3,
      importedCount: 2,
      skippedCount: 1,
      questions: [
        {
          questionType: 'SINGLE_CHOICE',
          content: 'Từ khóa kế thừa trong Java là gì?',
          explanation: 'Dùng extends cho lớp.',
          points: 2,
          options: [
            { content: 'implements', correct: false },
            { content: 'extends', correct: true },
          ],
        },
        {
          questionType: 'TRUE_FALSE',
          content: 'Java hỗ trợ đa kế thừa lớp.',
          explanation: 'Chỉ hỗ trợ đơn kế thừa lớp.',
          points: 1,
          options: [
            { content: 'Đúng', correct: false },
            { content: 'Sai', correct: true },
          ],
        },
      ],
      warnings: [
        { questionLabel: 'Câu 3', message: 'Chưa đánh dấu đáp án đúng.' },
      ],
    },
  })
  quizApi.createQuiz.mockResolvedValue({
    message: 'Đã xuất bản bộ quiz thành công.',
    result: { id: 'quiz-imported-1' },
  })

  render(
    <MemoryRouter initialEntries={['/quizzes/new']}>
      <Routes>
        <Route path="/quizzes/new" element={<QuizEditorPage {...sharedProps} />} />
        <Route path="/quizzes/:id" element={<h1>Trang chi tiết Quiz</h1>} />
      </Routes>
    </MemoryRouter>,
  )

  const openBtn = await screen.findByRole('button', { name: /Nhập từ Word/i })
  fireEvent.click(openBtn)

  expect(screen.getByRole('dialog')).toBeInTheDocument()

  const fileInput = screen.getByLabelText(/Chọn tệp \.docx/i)
  const legacyFile = new File(['old'], 'de-thi.doc', { type: 'application/msword' })
  fireEvent.change(fileInput, { target: { files: [legacyFile] } })
  expect(screen.getByRole('alert')).toHaveTextContent(/Định dạng \.doc cũ chưa được hỗ trợ/i)

  const docxFile = new File(['PK\x03\x04dummy'], 'on-tap.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  fireEvent.change(fileInput, { target: { files: [docxFile] } })
  fireEvent.click(screen.getByRole('button', { name: 'Đọc tệp và xem trước' }))

  await waitFor(() => expect(quizApi.importQuizFromDocx).toHaveBeenCalledWith(docxFile))
  expect(await screen.findByText(/Chưa đánh dấu đáp án đúng/i)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng 2 câu vào trình soạn thảo' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByLabelText('Tiêu đề bộ Quiz *')).toHaveValue('Ôn tập OOP từ Word')
  expect(screen.getByLabelText('Mô tả ngắn')).toHaveValue('Bộ câu hỏi nhập từ tệp mẫu')
  expect(screen.getByText('Danh sách câu hỏi (2)')).toBeInTheDocument()

  fireEvent.change(screen.getByLabelText('Môn học *'), { target: { value: 'subj-1' } })
  fireEvent.click(screen.getByRole('button', { name: 'Xuất bản ngay' }))

  await waitFor(() => expect(quizApi.createQuiz).toHaveBeenCalledTimes(1))
  const submitted = quizApi.createQuiz.mock.calls[0][0]
  expect(submitted.title).toBe('Ôn tập OOP từ Word')
  expect(submitted.questions).toHaveLength(2)
  expect(submitted.questions[0].content).toBe('Từ khóa kế thừa trong Java là gì?')
  expect(submitted.questions[0].points).toBe(2)
  expect(submitted.questions[1].questionType).toBe('TRUE_FALSE')
  expect(await screen.findByText('Trang chi tiết Quiz')).toBeInTheDocument()
})

it('appends imported .docx questions when QuizEditorPage already has question content', async () => {
  quizApi.importQuizFromDocx.mockResolvedValue({
    result: {
      suggestedTitle: null,
      suggestedDescription: null,
      totalDetected: 1,
      importedCount: 1,
      skippedCount: 0,
      questions: [
        {
          questionType: 'SINGLE_CHOICE',
          content: 'Câu nhập thêm từ Word',
          explanation: null,
          points: 1,
          options: [
            { content: 'Lựa chọn 1', correct: true },
            { content: 'Lựa chọn 2', correct: false },
          ],
        },
      ],
      warnings: [],
    },
  })

  render(
    <MemoryRouter initialEntries={['/quizzes/new']}>
      <Routes>
        <Route path="/quizzes/new" element={<QuizEditorPage {...sharedProps} />} />
      </Routes>
    </MemoryRouter>,
  )

  const firstQuestionTextarea = await screen.findByLabelText('Nội dung câu hỏi *')
  fireEvent.change(firstQuestionTextarea, { target: { value: 'Câu đã soạn sẵn' } })

  fireEvent.click(screen.getByRole('button', { name: /Nhập từ Word/i }))
  const fileInput = screen.getByLabelText(/Chọn tệp \.docx/i)
  const docxFile = new File(['PK\x03\x04dummy'], 'bo-sung.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  fireEvent.change(fileInput, { target: { files: [docxFile] } })
  fireEvent.click(screen.getByRole('button', { name: 'Đọc tệp và xem trước' }))

  const applyBtn = await screen.findByRole('button', { name: 'Áp dụng 1 câu vào trình soạn thảo' })
  expect(screen.getByLabelText(/Thêm vào cuối danh sách hiện có/i)).toBeChecked()
  fireEvent.click(applyBtn)

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByText('Danh sách câu hỏi (2)')).toBeInTheDocument()
  const textareas = screen.getAllByLabelText('Nội dung câu hỏi *')
  expect(textareas[0]).toHaveValue('Câu đã soạn sẵn')
  expect(textareas[1]).toHaveValue('Câu nhập thêm từ Word')
})

it('shows floating question navigator button on compact screens in QuizPlayPage', async () => {
  const originalMatchMedia = window.matchMedia
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: query === '(max-width: 960px)',
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))

  quizApi.getQuizAttempt.mockResolvedValue({
    result: {
      status: 'IN_PROGRESS',
      play: {
        attemptId: 'att-compact',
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
            content: 'Câu số 1',
            points: 1,
            options: [{ id: 'o1', content: 'A' }, { id: 'o2', content: 'B' }],
            selectedOptionIds: [],
            flagged: false,
            checked: false,
          },
          {
            questionId: 'q2',
            orderIndex: 1,
            questionType: 'SINGLE_CHOICE',
            content: 'Câu số 2',
            points: 1,
            options: [{ id: 'o3', content: 'C' }, { id: 'o4', content: 'D' }],
            selectedOptionIds: [],
            flagged: true,
            checked: false,
          },
        ],
      },
    },
  })

  try {
    render(
      <MemoryRouter initialEntries={['/quizzes/quiz-1/play?attemptId=att-compact']}>
        <Routes>
          <Route path="/quizzes/:id/play" element={<QuizPlayPage {...sharedProps} />} />
        </Routes>
      </MemoryRouter>,
    )

    await screen.findByText('Câu số 1')
    expect(screen.queryByRole('complementary', { name: 'Bảng điều hướng câu hỏi' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Danh sách câu/i }))
    expect(screen.getByRole('complementary', { name: 'Bảng điều hướng câu hỏi' })).toBeInTheDocument()
    const q2Btn = screen.getByRole('button', { name: /Đến câu 2, đã đánh dấu/i })
    expect(q2Btn).toHaveClass('quiz-nav-dot--flagged')

    fireEvent.click(q2Btn)
    expect(await screen.findByText('Câu số 2')).toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Bảng điều hướng câu hỏi' })).not.toBeInTheDocument()
  } finally {
    window.matchMedia = originalMatchMedia
  }
})
