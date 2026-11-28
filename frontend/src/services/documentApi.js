import { apiDelete, apiGet, apiPostForm, apiPostJson, apiPutForm } from './apiClient'
export { getAcademicCatalog } from './academicApi'

export function uploadDocument(metadata, file) {
  const formData = new FormData()
  formData.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
  )
  formData.append('file', file)
  return apiPostForm('/documents/upload', formData)
}

export function getDocumentScanStatus(documentId) {
  return apiGet(`/documents/${documentId}/scan-status`)
}

export function getMyDocuments(page = 0, size = 6) {
  return apiGet(`/documents/mine?${new URLSearchParams({ page, size })}`)
}

export function getMyDocumentDetail(documentId) {
  return apiGet(`/documents/mine/${encodeURIComponent(documentId)}/detail`)
}

export function deleteMyDocument(documentId) {
  return apiDelete(`/documents/${encodeURIComponent(documentId)}`)
}

export function updateMyDocument(documentId, metadata, file) {
  const formData = new FormData()
  formData.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }))
  if (file) formData.append('file', file)
  return apiPutForm(`/documents/mine/${encodeURIComponent(documentId)}`, formData)
}

export function submitMyDocumentForReview(documentId) {
  return apiPostJson(`/documents/mine/${encodeURIComponent(documentId)}/submit-review`)
}

export function getMyDocumentVersions(documentId) {
  return apiGet(`/documents/mine/${encodeURIComponent(documentId)}/versions`)
}
