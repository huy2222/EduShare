import {
  ApiError,
  apiGet,
  apiDelete,
  apiPostJson,
  clearCsrfToken,
  markAuthChanged,
  scheduleAccessRefresh,
} from './apiClient'
import { clearSubjectsCache } from './subjectApi'

export { ApiError }

const CURRENT_USER_CACHE_TTL = 60 * 1000
const SESSION_PRESENT_KEY = 'edushare.sessionPresent'
let currentUserCache = null
let currentUserRequest = null
let cacheGeneration = 0

export function login(email, password) {
  return apiPostJson('/auth/token', { email, password }).then(storeLogin)
}

function storeLogin(response) {
  if (response.result?.authenticated) {
    localStorage.setItem(SESSION_PRESENT_KEY, '1')
    clearCurrentUserCache()
    markAuthChanged()
    scheduleAccessRefresh(response.result.accessExpiresAt)
  }
  return response
}

export function register(fullName, email, password) {
  return apiPostJson('/auth/register', { fullName, email, password })
}

export function verifyEmail(email, otp) {
  return apiPostJson('/auth/verify-email', { email, otp })
}

export function resendVerificationCode(email) {
  return apiPostJson('/auth/resend-otp', { email })
}

export function requestPasswordReset(email) {
  return apiPostJson('/auth/forgot-password', { email })
}

export function verifyPasswordResetOtp(email, otp) {
  return apiPostJson('/auth/verify-password-reset-otp', { email, otp })
}

export function resetPassword(email, newPassword) {
  return apiPostJson('/auth/reset-password', { email, newPassword })
}

export function loginWithGoogle(idToken) {
  return apiPostJson('/auth/google', { idToken }).then(storeLogin)
}

export function linkGoogleAccount(linkToken, password) {
  return apiPostJson('/auth/google/link', { linkToken, password }).then(storeLogin)
}

export function getCurrentUser({ force = false } = {}) {
  const fresh = currentUserCache && Date.now() - currentUserCache.time < CURRENT_USER_CACHE_TTL
  if (!force && fresh) return Promise.resolve(currentUserCache.value)
  if (!force && currentUserRequest) return currentUserRequest
  const generation = cacheGeneration
  const pending = apiGet('/users/me')
    .then((response) => {
      if (generation === cacheGeneration) currentUserCache = { time: Date.now(), value: response }
      return response
    })
    .finally(() => { if (currentUserRequest === pending) currentUserRequest = null })
  currentUserRequest = pending
  return currentUserRequest
}

export function clearCurrentUserCache() {
  cacheGeneration += 1
  currentUserCache = null
  currentUserRequest = null
  clearSubjectsCache()
}

export async function logout() {
  try {
    return await apiPostJson('/auth/logout')
  } finally {
    localStorage.removeItem(SESSION_PRESENT_KEY)
    markAuthChanged()
    clearCsrfToken()
    clearCurrentUserCache()
  }
}

export function logoutAll() {
  return apiPostJson('/auth/logout-all').then((response) => {
    localStorage.removeItem(SESSION_PRESENT_KEY)
    markAuthChanged()
    clearCurrentUserCache()
    return response
  })
}

export function getSessions() {
  return apiGet('/auth/sessions')
}

export function revokeSession(id) {
  return apiDelete(`/auth/sessions/${encodeURIComponent(id)}`)
}
