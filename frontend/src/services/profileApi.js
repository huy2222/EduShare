import { apiDelete, apiGet, apiPutForm, apiPutJson } from './apiClient'

export function getMyProfile() {
  return apiGet('/users/me/profile')
}

export function updateMyProfile(profile) {
  return apiPutJson('/users/me/profile', profile)
}

export function uploadMyAvatar(file) {
  const formData = new FormData()
  formData.append('file', file)
  return apiPutForm('/users/me/profile/avatar', formData)
}

export function uploadMyCover(file) {
  const formData = new FormData()
  formData.append('file', file)
  return apiPutForm('/users/me/profile/cover', formData)
}

export function deleteMyCover() {
  return apiDelete('/users/me/profile/cover')
}
