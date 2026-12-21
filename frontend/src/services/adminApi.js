import { apiGet, apiGetBlob, apiPostJson, apiPutJson, apiDelete } from './apiClient'

export const getOverview = () => apiGet('/admin/overview')
export const getRoles = () => apiGet('/admin/roles')
export const getRoleOptions = () => apiGet('/admin/role-options')
export const getUsers = async (filters) => {
  const response = await apiGet(
    `/admin/users?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ''))}`,
  )
  return {
    ...response,
    result: { ...response.result, content: response.result.items },
  }
}
export const updateUser = (id, data) => apiPutJson(`/admin/users/${id}`, data)
export const getCatalog = (type, filters = {}) =>
  apiGet(`/admin/${type}?${new URLSearchParams(filters)}`)
export const getCatalogDetail = (type, id) => apiGet(`/admin/${type}/${id}`)
export const saveCatalog = (type, data) =>
  data.id
    ? apiPutJson(`/admin/${type}/${data.id}`, data)
    : apiPostJson(`/admin/${type}`, data)
export const deleteCatalog = (type, id) => apiDelete(`/admin/${type}/${id}`)
export const getModerationDocuments = (filters = {}, options = {}) => {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) params.set(key, value)
  })
  return apiGet(`/admin/documents?${params}`, options)
}
export const getModerationStats = () => apiGet('/admin/documents/stats')
export const exportModerationDocuments = (filters = {}) =>
  apiGetBlob(`/admin/documents/export?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value !== undefined && value !== null))}`)
export const getModerationDocument = (id) => apiGet(`/admin/documents/${id}`)
export const getAdminDocumentVersions = (id) => apiGet(`/admin/documents/${id}/versions`)
export const getAdminDocumentHistory = (id) => apiGet(`/admin/documents/${id}/history`)
export const getAdminDocumentReports = (id) => apiGet(`/admin/reports/documents/${id}`)
export const getAdminDocumentReportCount = (id) => apiGet(`/admin/reports/documents/${id}/count`)
export const getDocumentAiModeration = (id) => apiGet(`/admin/documents/${id}/ai-moderation`)
export const reanalyzeDocumentWithAi = (id) => apiPostJson(`/admin/documents/${id}/ai-moderation`, {})
export const getModerationDocumentContent = (id) =>
  apiGetBlob(`/admin/documents/${id}/content`)
export const getModerationDocumentPreview = (id) =>
  apiGetBlob(`/admin/documents/${id}/preview`)
export const moderateDocument = (id, action, reason = '') =>
  apiPostJson(`/admin/documents/${id}/moderate`, { action, reason })

export const getModerationPosts = (filters = {}, options = {}) => {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) params.set(key, value)
  })
  return apiGet(`/admin/posts?${params}`, options)
}
export const getModerationPostStats = () => apiGet('/admin/posts/stats')
export const getModerationPost = (id) => apiGet(`/admin/posts/${id}`)
export const getAdminPostHistory = (id) => apiGet(`/admin/posts/${id}/history`)
export const getAdminPostReports = (id) => apiGet(`/admin/reports/posts/${id}`)
export const getAdminPostReportCount = (id) => apiGet(`/admin/reports/posts/${id}/count`)
export const getPostAiReport = (id, reportId) => apiGet(`/admin/posts/${id}/ai-moderation/reports/${reportId}`)
export const savePostReviewDecision = (id, payload) => apiPutJson(`/admin/posts/${id}/review-decision`, payload)
export const getPostAttachment = (postId, documentId) => apiGet(`/admin/posts/${postId}/documents/${documentId}`)
export const getPostAttachmentPreview = (postId, documentId) => apiGetBlob(`/admin/posts/${postId}/documents/${documentId}/preview`)
export const getPostAttachmentContent = (postId, documentId) => apiGetBlob(`/admin/posts/${postId}/documents/${documentId}/content`)
export const getPostAttachmentAi = (postId, documentId) => apiGet(`/admin/posts/${postId}/documents/${documentId}/ai-moderation`)
export const reanalyzePostAttachmentAi = (postId, documentId) => apiPostJson(`/admin/posts/${postId}/documents/${documentId}/ai-moderation`, {})
export const getPostAiModeration = (id) => apiGet(`/admin/posts/${id}/ai-moderation`)
export const reanalyzePostWithAi = (id) => apiPostJson(`/admin/posts/${id}/ai-moderation`, {})
export const moderatePost = (id, action, reason = '', expectedVersionId) =>
  apiPostJson(`/admin/posts/${id}/moderate`, { action, reason, expectedVersionId })

export const getAdminReports = (filters = {}) => {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) params.set(key, value)
  })
  return apiGet(`/admin/reports?${params}`)
}
export const getAdminReportStats = () => apiGet('/admin/reports/stats')
export const getAdminReport = (id) => apiGet(`/admin/reports/${encodeURIComponent(id)}`)
export const getAdminReportPreview = (id) =>
  apiGetBlob(`/admin/reports/${encodeURIComponent(id)}/preview`)
export const startAdminReportReview = (id) =>
  apiPostJson(`/admin/reports/${encodeURIComponent(id)}/review`, {})
export const resolveAdminReport = (id, payload) =>
  apiPostJson(`/admin/reports/${encodeURIComponent(id)}/resolve`, payload)
export const restoreAdminReportTarget = (id, reason) =>
  apiPostJson(`/admin/reports/${encodeURIComponent(id)}/restore-target`, { reason })

export const getAdminQuizzes = (filters = {}, options = {}) => {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) params.set(key, value)
  })
  return apiGet(`/admin/quizzes?${params}`, options)
}
export const getAdminQuizStats = () => apiGet('/admin/quizzes/stats')
export const setAdminQuizVisibility = (id, hidden, reason = '') =>
  apiPostJson(`/admin/quizzes/${encodeURIComponent(id)}/visibility`, { hidden, reason })
