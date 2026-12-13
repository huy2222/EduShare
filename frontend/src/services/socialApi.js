import { apiDelete, apiGet, apiPostJson } from './apiClient'

const buildParams = (entries) => {
  const params = new URLSearchParams()
  Object.entries(entries).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value))
    }
  })
  return params.toString()
}

export function getFriendSummary() {
  return apiGet('/friends/summary')
}

export function getFriends({ query = '', page = 0, size = 20 } = {}) {
  return apiGet(`/friends?${buildParams({ query, page, size })}`)
}

export function getIncomingFriendRequests({ page = 0, size = 20 } = {}) {
  return apiGet(`/friends/requests/incoming?${buildParams({ page, size })}`)
}

export function getOutgoingFriendRequests({ page = 0, size = 20 } = {}) {
  return apiGet(`/friends/requests/outgoing?${buildParams({ page, size })}`)
}

export function getBlockedUsers({ page = 0, size = 20 } = {}) {
  return apiGet(`/friends/blocked?${buildParams({ page, size })}`)
}

export function searchSocialUsers({ query = '', facultyId = '', majorId = '', page = 0, size = 20 } = {}) {
  return apiGet(`/friends/search?${buildParams({ query, facultyId, majorId, page, size })}`)
}

export function getFriendSuggestions(limit = 12) {
  return apiGet(`/friends/suggestions?${buildParams({ limit })}`)
}

export function sendFriendRequest(targetUserId) {
  return apiPostJson(`/friends/requests/${encodeURIComponent(targetUserId)}`)
}

export function acceptFriendRequest(requesterUserId) {
  return apiPostJson(`/friends/requests/${encodeURIComponent(requesterUserId)}/accept`)
}

export function rejectFriendRequest(requesterUserId) {
  return apiDelete(`/friends/requests/${encodeURIComponent(requesterUserId)}/reject`)
}

export function cancelFriendRequest(targetUserId) {
  return apiDelete(`/friends/requests/${encodeURIComponent(targetUserId)}`)
}

export function unfriendUser(friendUserId) {
  return apiDelete(`/friends/${encodeURIComponent(friendUserId)}`)
}

export function blockUser(targetUserId) {
  return apiPostJson(`/friends/block/${encodeURIComponent(targetUserId)}`)
}

export function unblockUser(targetUserId) {
  return apiDelete(`/friends/block/${encodeURIComponent(targetUserId)}`)
}

export function getPublicUserProfile(userId, { authenticated = false } = {}) {
  return apiGet(
    `/users/${encodeURIComponent(userId)}/profile`,
    authenticated ? undefined : { credentials: 'omit' },
  )
}

export function getUserPublicPosts(userId, { page = 0, size = 10, authenticated = false } = {}) {
  return apiGet(
    `/users/${encodeURIComponent(userId)}/posts?${buildParams({ page, size })}`,
    authenticated ? undefined : { credentials: 'omit' },
  )
}

export function getUserPublicDocuments(userId, { page = 0, size = 12, authenticated = false } = {}) {
  return apiGet(
    `/users/${encodeURIComponent(userId)}/documents?${buildParams({ page, size })}`,
    authenticated ? undefined : { credentials: 'omit' },
  )
}

export function getUserPublicQuizzes(userId, { page = 0, size = 12, authenticated = false } = {}) {
  return apiGet(
    `/users/${encodeURIComponent(userId)}/quizzes?${buildParams({ page, size })}`,
    authenticated ? undefined : { credentials: 'omit' },
  )
}

export function getUserPublicFriends(userId, { page = 0, size = 12, authenticated = false } = {}) {
  return apiGet(
    `/users/${encodeURIComponent(userId)}/friends?${buildParams({ page, size })}`,
    authenticated ? undefined : { credentials: 'omit' },
  )
}
