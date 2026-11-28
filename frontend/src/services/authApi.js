import {
  ApiError,
  apiGet,
  apiPostJson,
  clearCsrfToken,
} from './apiClient'

export { ApiError }

const CURRENT_USER_CACHE_TTL = 60 * 1000
let currentUserCache = null
let currentUserRequest = null

export function login(email, password) {
  return apiPostJson('/auth/token', { email, password })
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
  return apiPostJson('/auth/google', { idToken })
}

export function linkGoogleAccount(linkToken, password) {
  return apiPostJson('/auth/google/link', { linkToken, password })
}

export function getCurrentUser({ force = false } = {}) {
  const fresh = currentUserCache && Date.now() - currentUserCache.time < CURRENT_USER_CACHE_TTL
  if (!force && fresh) return Promise.resolve(currentUserCache.value)
  if (!force && currentUserRequest) return currentUserRequest
  currentUserRequest = apiGet('/users/me')
    .then((response) => {
      currentUserCache = { time: Date.now(), value: response }
      return response
    })
    .finally(() => { currentUserRequest = null })
  return currentUserRequest
}

export function clearCurrentUserCache() {
  currentUserCache = null
  currentUserRequest = null
}

export async function logout() {
  try {
    return await apiPostJson('/auth/logout')
  } finally {
    clearCsrfToken()
    clearCurrentUserCache()
  }
}
