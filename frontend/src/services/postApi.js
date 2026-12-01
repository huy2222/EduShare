import { apiGet, apiPostJson, apiPutJson } from './apiClient'

export function getFeedPosts(page = 0, size = 10) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/posts/feed?${params.toString()}`, { credentials: 'omit' })
}

export function getMyPosts(page = 0, size = 20) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/posts/mine?${params.toString()}`)
}

export function getMyPostDetail(postId) {
  return apiGet(`/posts/mine/${encodeURIComponent(postId)}`)
}

export function updateMyPost(postId, payload) {
  return apiPutJson(`/posts/mine/${encodeURIComponent(postId)}`, payload)
}

export function submitMyPostForReview(postId) {
  return apiPostJson(`/posts/mine/${encodeURIComponent(postId)}/submit-review`)
}
