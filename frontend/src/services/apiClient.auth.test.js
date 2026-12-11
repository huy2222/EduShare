import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiGet, apiPostJson, clearCsrfToken, markAuthChanged, scheduleAccessRefresh } from './apiClient'

const reply = (status, result = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => ({ code: status === 401 ? 1006 : 1000, result }),
})

describe('HttpOnly cookie session refresh', () => {
  beforeEach(() => {
    clearCsrfToken()
    markAuthChanged()
  })
  afterEach(() => {
    markAuthChanged()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('passes an abort signal to a GET request', async () => {
    const fetchMock = vi.fn(async () => reply(200))
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()

    await apiGet('/admin/documents', { signal: controller.signal })

    expect(fetchMock).toHaveBeenCalledWith('/api/admin/documents', {
      credentials: 'include', signal: controller.signal,
    })
  })

  it('renews the access cookie before expiry without showing the expiry dialog', async () => {
    vi.useFakeTimers()
    const expired = vi.fn()
    window.addEventListener('edushare:session-expired', expired)
    const fetchMock = vi.fn(async (url) => {
      if (url === '/api/auth/csrf') return reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' })
      if (url === '/api/auth/refresh') return reply(200, {
        authenticated: true,
        accessExpiresAt: new Date(Date.now() + 61_000).toISOString(),
      })
      return reply(401)
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiGet('/users/me')).rejects.toMatchObject({ status: 401 })
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(2)
    expect(expired).not.toHaveBeenCalled()
    window.removeEventListener('edushare:session-expired', expired)
  })

  it('keeps the session when a background refresh fails but the next request can renew it', async () => {
    vi.useFakeTimers()
    const expired = vi.fn()
    window.addEventListener('edushare:session-expired', expired)
    let refreshCalls = 0
    let userCalls = 0
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/csrf') return reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' })
      if (url === '/api/auth/refresh') {
        refreshCalls += 1
        return refreshCalls <= 2 ? reply(401) : reply(200, { authenticated: true })
      }
      userCalls += 1
      return userCalls === 1 ? reply(401) : reply(200, { email: 'student@example.com' })
    }))

    scheduleAccessRefresh(new Date(Date.now() + 61_000).toISOString())
    await vi.advanceTimersByTimeAsync(1_000)
    expect(refreshCalls).toBe(2)
    expect(expired).not.toHaveBeenCalled()
    expect((await apiGet('/users/me')).result.email).toBe('student@example.com')
    expect(refreshCalls).toBe(3)
    expect(expired).not.toHaveBeenCalled()
    window.removeEventListener('edushare:session-expired', expired)
  })

  it('checks a 401 refresh again with fresh CSRF before expiring the session', async () => {
    const expired = vi.fn()
    window.addEventListener('edushare:session-expired', expired)
    let refreshCalls = 0
    let userCalls = 0
    const fetchMock = vi.fn(async (url) => {
      if (url === '/api/auth/csrf') return reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' })
      if (url === '/api/auth/refresh') {
        refreshCalls += 1
        return refreshCalls === 1 ? reply(401) : reply(200, { authenticated: true })
      }
      userCalls += 1
      return userCalls === 1 ? reply(401) : reply(200, { email: 'student@example.com' })
    })
    vi.stubGlobal('fetch', fetchMock)

    expect((await apiGet('/users/me')).result.email).toBe('student@example.com')
    expect(refreshCalls).toBe(2)
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/csrf')).toHaveLength(2)
    expect(expired).not.toHaveBeenCalled()
    window.removeEventListener('edushare:session-expired', expired)
  })

  it('shares one refresh for concurrent 401 responses and retries requests once', async () => {
    let userCalls = 0
    const fetchMock = vi.fn(async (url) => {
      if (url === '/api/auth/csrf') return reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' })
      if (url === '/api/auth/refresh') return reply(200, { authenticated: true })
      userCalls += 1
      return userCalls <= 2 ? reply(401) : reply(200, { email: 'student@example.com' })
    })
    vi.stubGlobal('fetch', fetchMock)

    const [first, second] = await Promise.all([apiGet('/users/me'), apiGet('/users/me')])

    expect(first.result.email).toBe('student@example.com')
    expect(second.result.email).toBe('student@example.com')
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1)
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/users/me')).toHaveLength(4)
    expect(fetchMock.mock.calls.every(([, options]) => !options.headers?.Authorization)).toBe(true)
    expect(localStorage.getItem('edushare.accessToken')).toBeNull()
  })

  it('restores login after reload using the refresh cookie', async () => {
    let userCalls = 0
    const fetchMock = vi.fn(async (url) => {
      if (url === '/api/auth/csrf') return reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' })
      if (url === '/api/auth/refresh') return reply(200, { authenticated: true })
      userCalls += 1
      return userCalls === 1 ? reply(401) : reply(200, { email: 'student@example.com' })
    })
    vi.stubGlobal('fetch', fetchMock)

    expect((await apiGet('/users/me')).result.email).toBe('student@example.com')
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1)
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/users/me')
      .every(([, options]) => options.credentials === 'include')).toBe(true)
  })

  it('marks the session expired only when refresh returns unauthorized', async () => {
    const expired = vi.fn()
    window.addEventListener('edushare:session-expired', expired)
    const fetchMock = vi.fn(async (url) => url === '/api/auth/csrf'
      ? reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' }) : reply(401))
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiGet('/users/me')).rejects.toMatchObject({ status: 401, sessionExpired: true })
    expect(expired).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(2)
    window.removeEventListener('edushare:session-expired', expired)
  })

  it('does not expire the session when CSRF retrieval fails before refresh', async () => {
    const expired = vi.fn()
    window.addEventListener('edushare:session-expired', expired)
    const fetchMock = vi.fn(async (url) => url === '/api/auth/csrf' ? reply(401) : reply(401))
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiGet('/users/me')).rejects.toMatchObject({ status: 401 })
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/auth/refresh')).toBe(false)
    expect(expired).not.toHaveBeenCalled()
    window.removeEventListener('edushare:session-expired', expired)
  })

  it('keeps session state on a transient refresh network error', async () => {
    const expired = vi.fn()
    window.addEventListener('edushare:session-expired', expired)
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/csrf') return reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' })
      if (url === '/api/auth/refresh') throw new Error('network')
      return reply(401)
    }))

    await expect(apiGet('/users/me')).rejects.toMatchObject({ status: 0 })
    expect(expired).not.toHaveBeenCalled()
    window.removeEventListener('edushare:session-expired', expired)
  })

  it('does not refresh on 403 and does not loop after a 401 retry', async () => {
    const forbidden = vi.fn(async () => reply(403))
    vi.stubGlobal('fetch', forbidden)
    await expect(apiGet('/users/me')).rejects.toMatchObject({ status: 403 })
    expect(forbidden).toHaveBeenCalledTimes(1)

    const retried = vi.fn(async (url) => url === '/api/auth/csrf'
      ? reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' })
      : url === '/api/auth/refresh' ? reply(200, { authenticated: true }) : reply(401))
    vi.stubGlobal('fetch', retried)
    await expect(apiGet('/users/me')).rejects.toMatchObject({ status: 401 })
    expect(retried.mock.calls.filter(([url]) => url === '/api/users/me')).toHaveLength(2)
  })

  it('does not refresh a failed public registration', async () => {
    const fetchMock = vi.fn(async (url) => url === '/api/auth/csrf'
      ? reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' }) : reply(401))
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiPostJson('/auth/register', {})).rejects.toMatchObject({ status: 401 })
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/auth/refresh')).toBe(false)
  })

  it('does not expire a newer login when an older refresh fails', async () => {
    let finishRefresh
    const expired = vi.fn()
    window.addEventListener('edushare:session-expired', expired)
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/csrf') return reply(200, { token: 'csrf', headerName: 'X-XSRF-TOKEN' })
      if (url === '/api/auth/refresh') return new Promise((resolve) => { finishRefresh = resolve })
      return reply(401)
    }))

    const pending = apiGet('/users/me')
    await vi.waitFor(() => expect(finishRefresh).toBeTypeOf('function'))
    markAuthChanged()
    finishRefresh(reply(401))
    await expect(pending).rejects.toMatchObject({ status: 401 })
    expect(expired).not.toHaveBeenCalled()
    window.removeEventListener('edushare:session-expired', expired)
  })
})
