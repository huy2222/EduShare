const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(message, code, status) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

let csrf = null
let refreshRequest = null
let authVersion = 0
let refreshTimer = null
let expiredAuthVersion = -1

export function markAuthChanged() {
  authVersion += 1
  clearTimeout(refreshTimer)
  refreshTimer = null
}

export function scheduleAccessRefresh(expiresAt) {
  clearTimeout(refreshTimer)
  refreshTimer = null
  const remaining = Date.parse(expiresAt) - Date.now()
  if (!Number.isFinite(remaining) || remaining <= 0) return
  const delay = remaining > 60_000 ? remaining - 60_000 : Math.max(1_000, remaining * 0.8)
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    const version = authVersion
    refreshSession().catch(async (error) => {
      if (error.refreshRejected && version === authVersion) {
        csrf = null
        await refreshSession().catch(() => {})
      }
    })
  }, Math.min(delay, 2_147_483_647))
}

const isAuthRequest = (path) => /^\/auth\/(?:token|refresh|logout|register|verify-email|resend-otp|forgot-password|verify-password-reset-otp|reset-password|google(?:\/link)?)$/.test(path)

async function refreshAccessCookie() {
  const version = authVersion
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = await getCsrfToken()
    let response
    try {
      response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST', credentials: 'include', headers: { [token.headerName]: token.token },
      })
    } catch {
      throw new ApiError('Không thể kết nối tới máy chủ. Vui lòng thử lại.', undefined, 0)
    }
    if (response.status === 403 && attempt === 0) {
      csrf = null
      continue
    }
    let payload
    try {
      payload = await parseResponse(response)
    } catch (error) {
      if (response.status === 401) error.refreshRejected = true
      throw error
    }
    if (!payload.result?.authenticated) throw new ApiError('Phản hồi làm mới phiên không hợp lệ.', undefined, 502)
    if (version !== authVersion) throw new ApiError('Phiên đăng nhập đã thay đổi.', undefined, 409)
    scheduleAccessRefresh(payload.result.accessExpiresAt)
    return payload
  }
  throw new ApiError('Không thể làm mới phiên đăng nhập.', undefined, 403)
}

export function refreshSession() {
  if (!refreshRequest) {
    refreshRequest = refreshAccessCookie()
      .finally(() => { refreshRequest = null })
  }
  return refreshRequest
}

async function renewAfterUnauthorized(version) {
  try {
    await refreshSession()
  } catch (error) {
    if (!error.refreshRejected || version !== authVersion) throw error

    // A background refresh or another tab may have changed the cookies.
    // Re-read CSRF and confirm the refresh token is unusable before signing out.
    csrf = null
    try {
      await refreshSession()
    } catch (confirmedError) {
      if (confirmedError.refreshRejected && version === authVersion) {
        confirmedError.sessionExpired = true
        if (expiredAuthVersion !== version) {
          expiredAuthVersion = version
          clearTimeout(refreshTimer)
          refreshTimer = null
          window.dispatchEvent(new Event('edushare:session-expired'))
        }
      }
      throw confirmedError
    }
  }
}

async function fetchWithAuth(path, options = {}) {
  const version = authVersion
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, options)
  } catch {
    throw new ApiError('Không thể kết nối tới máy chủ. Vui lòng thử lại.', undefined, 0)
  }
  if (response.status !== 401 || isAuthRequest(path) || options.credentials === 'omit'
      || version !== authVersion) return response
  await renewAfterUnauthorized(version)
  try {
    return await fetch(`${API_BASE_URL}${path}`, options)
  } catch {
    throw new ApiError('Không thể kết nối tới máy chủ. Vui lòng thử lại.', undefined, 0)
  }
}

async function parseResponse(response) {
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new ApiError(payload.message || 'Yêu cầu không thành công.', payload.code, response.status)
  }
  return payload
}

async function getCsrfToken() {
  if (csrf) return csrf

  let response
  try {
    response = await fetch(`${API_BASE_URL}/auth/csrf`, { credentials: 'include' })
  } catch {
    throw new ApiError('Không thể kết nối tới máy chủ. Vui lòng thử lại.', undefined, 0)
  }

  const payload = await parseResponse(response)
  csrf = {
    token: payload.result.token,
    headerName: payload.result.headerName,
  }
  return csrf
}

async function requestWithCsrf(path, buildOptions) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const csrfToken = await getCsrfToken()
    let response
    response = await fetchWithAuth(path, buildOptions(csrfToken))

    if (response.status === 403 && attempt === 0) {
      csrf = null
      continue
    }
    return parseResponse(response)
  }

  throw new ApiError('Yêu cầu không thành công.', undefined, 403)
}

export async function apiGet(path, { credentials = 'include', signal } = {}) {
  const response = await fetchWithAuth(path, { credentials, signal })
  return parseResponse(response)
}

export async function apiGetBlob(path, { credentials = 'include' } = {}) {
  const response = await fetchWithAuth(path, { credentials })
  if (!response.ok) {
    await parseResponse(response)
  }
  return response.blob()
}

export function apiPostJson(path, body) {
  return requestWithCsrf(path, (csrfToken) => ({
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      [csrfToken.headerName]: csrfToken.token,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }))
}

export function apiPutJson(path, body) {
  return requestWithCsrf(path, (csrfToken) => ({
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      [csrfToken.headerName]: csrfToken.token,
    },
    body: JSON.stringify(body),
  }))
}

export function apiPostForm(path, formData) {
  return requestWithCsrf(path, (csrfToken) => ({
    method: 'POST',
    credentials: 'include',
    headers: { [csrfToken.headerName]: csrfToken.token },
    body: formData,
  }))
}

export function apiPutForm(path, formData) {
  return requestWithCsrf(path, (csrfToken) => ({
    method: 'PUT',
    credentials: 'include',
    headers: { [csrfToken.headerName]: csrfToken.token },
    body: formData,
  }))
}

export function clearCsrfToken() {
  csrf = null
}

export function apiDelete(path) {
  return requestWithCsrf(path, (csrfToken) => ({
    method: 'DELETE', credentials: 'include',
    headers: { [csrfToken.headerName]: csrfToken.token },
  }))
}
