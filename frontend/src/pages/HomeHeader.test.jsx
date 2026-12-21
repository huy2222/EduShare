import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { HomeHeader } from './HomePage'

afterEach(() => vi.unstubAllGlobals())

it('keeps one search field and its query when switching navigation layouts', () => {
  const media = Object.assign(new EventTarget(), { matches: true })
  vi.stubGlobal('matchMedia', () => media)
  render(
    <MemoryRouter initialEntries={['/feed']}>
      <HomeHeader />
    </MemoryRouter>,
  )

  const toggle = screen.getByRole('button', { name: 'Mở điều hướng' })
  fireEvent.click(toggle)
  const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' })
  const search = within(nav).getByRole('searchbox')
  fireEvent.change(search, { target: { value: 'Giải thuật' } })
  fireEvent.keyDown(search, { key: 'Escape' })
  expect(toggle).toHaveFocus()
  expect(toggle).toHaveAttribute('aria-expanded', 'false')

  fireEvent.click(toggle)
  act(() => {
    media.matches = false
    media.dispatchEvent(new Event('change'))
  })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(within(nav).queryByRole('searchbox')).toBeNull()
  expect(screen.getByRole('searchbox')).toHaveValue('Giải thuật')
})
