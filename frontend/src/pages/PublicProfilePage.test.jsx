import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import PublicProfilePage from './PublicProfilePage'

function renderProfile(slug) {
  return render(
    <MemoryRouter initialEntries={[`/feed/profile/${slug}`]}>
      <Routes>
        <Route path="/feed/profile/:slug" element={<PublicProfilePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('public feed profiles', () => {
  it('shows profile details and public posts', () => {
    renderProfile('tran-minh-tri')
    expect(screen.getByRole('heading', { level: 1, name: 'Trần Minh Trí' })).toBeInTheDocument()
    expect(screen.getByText('Bài viết của Trần Minh Trí')).toBeInTheDocument()
    expect(screen.getByText(/Composition thay vì Inheritance/)).toBeInTheDocument()
  })

  it('shows an empty state for a profile without public posts', () => {
    renderProfile('le-hoang-long')
    expect(screen.getByText('Chưa có bài viết công khai')).toBeInTheDocument()
  })
})
