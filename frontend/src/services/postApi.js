import { apiDelete, apiGet, apiPostForm, apiPostJson, apiPutJson } from './apiClient'

export function getFeedPosts(page = 0, size = 10, { scope = 'all', authenticated = false } = {}) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (scope && scope !== 'all') {
    params.set('scope', scope)
  }
  return apiGet(
    `/posts/feed?${params.toString()}`,
    authenticated || scope === 'friends' ? undefined : { credentials: 'omit' },
  )
}

export function getPublicPost(postId) {
  return apiGet(`/posts/${encodeURIComponent(postId)}/feed`, { credentials: 'omit' })
}

export function getMyFeedPosts(page = 0, size = 10) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/posts/mine/feed?${params.toString()}`)
}

export function getSavedFeedPosts(page = 0, size = 10) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/posts/saved?${params.toString()}`)
}

export function getPostDetail(postId) {
  return apiGet(`/posts/${encodeURIComponent(postId)}`)
}

export function setPostLike(postId, liked) {
  const path = `/posts/${encodeURIComponent(postId)}/like`
  return liked ? apiPutJson(path, {}) : apiDelete(path)
}

export function getPostLikes(postId, page = 0, size = 20) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiGet(`/posts/${encodeURIComponent(postId)}/likes?${params.toString()}`)
}

export function setPostSave(postId, saved) {
  const path = `/posts/${encodeURIComponent(postId)}/save`
  return saved ? apiPutJson(path, {}) : apiDelete(path)
}

export function sharePost(postId) {
  return apiPostJson(`/posts/${encodeURIComponent(postId)}/share`)
}

export function getPostComments(postId, optionsOrPage = {}, sizeArg) {
  const options = typeof optionsOrPage === 'number'
    ? { parentId: null, page: optionsOrPage, size: sizeArg ?? 20 }
    : (optionsOrPage || {})
  const { parentId = null, page = 0, size = 20 } = options
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (parentId) {
    params.set('parentId', parentId)
  }
  return apiGet(`/posts/${encodeURIComponent(postId)}/comments?${params.toString()}`)
}

export function createPostComment(postId, content, parentId = null) {
  return apiPostJson(`/posts/${encodeURIComponent(postId)}/comments`, {
    content,
    ...(parentId ? { parentId } : {}),
  })
}

export function updatePostComment(postId, commentId, content) {
  return apiPutJson(`/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`, {
    content,
  })
}

export function deletePostComment(postId, commentId) {
  return apiDelete(`/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`)
}

export function setPostCommentLike(postId, commentId, liked) {
  const path = `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`
  return liked ? apiPutJson(path, {}) : apiDelete(path)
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

export function uploadPostImage(file) {
  const formData = new FormData()
  formData.append('file', file)
  return apiPostForm('/posts/images/upload', formData)
}

export function submitMyPostForReview(postId) {
  return apiPostJson(`/posts/mine/${encodeURIComponent(postId)}/submit-review`)
}

export function deleteMyPost(postId) {
  return apiDelete(`/posts/mine/${encodeURIComponent(postId)}`)
}
