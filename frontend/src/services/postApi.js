import { apiGet } from './apiClient'

export function getFeedPosts(page = 0, size = 10) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/posts/feed?${params.toString()}`, { credentials: 'omit' })
}
