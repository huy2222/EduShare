import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import SessionsPage from './SessionsPage'
import { getSessions, logoutAll, revokeSession } from '../services/authApi'

vi.mock('../services/authApi', () => ({
  getSessions: vi.fn(), logoutAll: vi.fn(), revokeSession: vi.fn(),
}))
vi.mock('./ProfilePages', () => ({
  ProfileShell: ({ children }) => <div>{children}</div>,
}))

describe('session management', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getSessions.mockResolvedValue({ result: [{
      id: 7, deviceName: 'Browser A', ipAddress: '127.0.0.1',
      createdAt: '2026-12-07T00:00:00Z', lastUsedAt: null, expiresAt: '2026-12-14T00:00:00Z',
    }] })
    revokeSession.mockResolvedValue({ code: 1000 })
    logoutAll.mockResolvedValue({ code: 1000 })
  })

  it('shows sessions and removes only the revoked row', async () => {
    render(<MemoryRouter><SessionsPage authenticated onLogout={() => {}} /></MemoryRouter>)
    expect(await screen.findByText('Browser A')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thu hồi phiên' }))
    await waitFor(() => expect(revokeSession).toHaveBeenCalledWith(7))
    expect(await screen.findByText('Không có phiên đăng nhập còn hiệu lực.')).toBeInTheDocument()
    expect(logoutAll).not.toHaveBeenCalled()
  })
})
