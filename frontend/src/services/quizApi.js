import { apiDelete, apiGet, apiGetBlob, apiPostForm, apiPostJson, apiPutJson } from './apiClient'

export function getQuizzes(filters = {}) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value != null) params.set(key, value)
  })
  const query = params.toString()
  return apiGet(`/quizzes${query ? `?${query}` : ''}`)
}

export function getMyQuizzes(filters = {}) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value != null) params.set(key, value)
  })
  const query = params.toString()
  return apiGet(`/quizzes/mine${query ? `?${query}` : ''}`)
}

export function getMyQuizAttempts(filters = {}) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value != null) params.set(key, value)
  })
  const query = params.toString()
  return apiGet(`/quizzes/attempts${query ? `?${query}` : ''}`)
}

export function getQuizDetail(id) {
  return apiGet(`/quizzes/${encodeURIComponent(id)}`)
}

export function getQuizForEdit(id) {
  return apiGet(`/quizzes/${encodeURIComponent(id)}/edit`)
}

export function createQuiz(payload) {
  return apiPostJson('/quizzes', payload)
}

export function updateQuiz(id, payload) {
  return apiPutJson(`/quizzes/${encodeURIComponent(id)}`, payload)
}

export function deleteQuiz(id) {
  return apiDelete(`/quizzes/${encodeURIComponent(id)}`)
}

export function uploadQuizImage(file) {
  const formData = new FormData()
  formData.append('file', file)
  return apiPostForm('/quizzes/images/upload', formData)
}

export function importQuizFromDocx(file) {
  const formData = new FormData()
  formData.append('file', file)
  return apiPostForm('/quizzes/import/docx', formData)
}

export function downloadQuizImportTemplate() {
  return apiGetBlob('/quizzes/import/template')
}

export function startQuizAttempt(quizId, payload) {
  return apiPostJson(`/quizzes/${encodeURIComponent(quizId)}/attempts`, payload)
}

export function getQuizAttempt(attemptId) {
  return apiGet(`/quizzes/attempts/${encodeURIComponent(attemptId)}`)
}

export function saveQuizAnswer(attemptId, questionId, payload) {
  return apiPutJson(
    `/quizzes/attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(questionId)}`,
    payload,
  )
}

export function checkQuizAnswer(attemptId, questionId, selectedOptionIds) {
  return apiPostJson(
    `/quizzes/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/check`,
    { selectedOptionIds },
  )
}

export function submitQuizAttempt(attemptId, answers) {
  return apiPostJson(
    `/quizzes/attempts/${encodeURIComponent(attemptId)}/submit`,
    answers ? { answers } : {},
  )
}
