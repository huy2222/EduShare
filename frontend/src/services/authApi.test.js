import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { login, register } from './authApi'
import { clearCsrfToken, markAuthChanged } from './apiClient'

describe('authApi development URLs', () => {
  beforeEach(() => clearCsrfToken())
  afterEach(() => {
    markAuthChanged()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('starts automatic renewal after a successful login', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn(async (url) => {
      if (url === '/api/auth/csrf') return {
        ok: true, status: 200,
        json: async () => ({ result: { token: 'csrf', headerName: 'X-XSRF-TOKEN' } }),
      }
      return {
        ok: true, status: 200,
        json: async () => ({ result: {
          authenticated: true,
          accessExpiresAt: new Date(Date.now() + 61_000).toISOString(),
        } }),
      }
    })
    vi.stubGlobal('fetch', fetchMock)

    await login('student@example.com', 'Password123')
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1)
  })

  it('uses the same-origin Vite proxy for login and registration', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          code: 1000,
          result: { token: 'csrf-token', headerName: 'X-XSRF-TOKEN' },
        }),
      })
      .mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({ code: 1000, result: {} }),
      })
    vi.stubGlobal('fetch', fetchMock)

    await login('student@example.com', 'Password123')
    await register('Nguyen Van A', 'student@example.com', 'Password123')

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/auth/csrf', {
      credentials: 'include',
    })
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/auth/token', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': 'csrf-token' },
      body: JSON.stringify({ email: 'student@example.com', password: 'Password123' }),
    })
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': 'csrf-token' },
      body: JSON.stringify({
        fullName: 'Nguyen Van A',
        email: 'student@example.com',
        password: 'Password123',
      }),
    })
  })
})
