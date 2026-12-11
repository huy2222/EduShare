import { apiGet, apiPostForm, apiPostJson, apiPutJson } from './apiClient'

export function getFeedPosts(page = 0, size = 10) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/posts/feed?${params.toString()}`, { credentials: 'omit' })
}

export function getPublicPost(postId) {
  return apiGet(`/posts/${encodeURIComponent(postId)}/feed`, { credentials: 'omit' })
}

export function getMyFeedPosts(page = 0, size = 10) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/posts/mine/feed?${params.toString()}`)
}

export function getMyPosts(page = 0, size = 20) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/posts/mine?${params.toString()}`)
}

export function getMyPostDetail(postId) {
  return apiGet(`/posts/mine/${encodeURIComponent(postId)}`)
}

export function getPostComments(postId, page = 0, size = 10) {
  return apiGet(`/posts/${encodeURIComponent(postId)}/comments?page=${page}&size=${size}`, { credentials: 'omit' })
}

export function createPostComment(postId, content) {
  return apiPostJson(`/posts/${encodeURIComponent(postId)}/comments`, { content })
}

export function updateMyPost(postId, payload) {
  return apiPutJson(`/posts/mine/${encodeURIComponent(postId)}`, payload)
}

export function uploadPostImage(file) {
  const formData = new FormData()
  formData.append('file', file)
  return apiPostForm('/posts/images/upload', formData)
}

export function submitMyPostForReview(postId) {
  return apiPostJson(`/posts/mine/${encodeURIComponent(postId)}/submit-review`)
}
