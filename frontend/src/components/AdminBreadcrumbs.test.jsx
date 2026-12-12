import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { expect, it } from 'vitest'
import AdminBreadcrumbs from './AdminBreadcrumbs'

function Location() {
  const location = useLocation()
  return <output data-testid="location">{JSON.stringify({ path: location.pathname + location.search, state: location.state })}</output>
}

it.each([
  ['document', 'documents', 'Quản lý tài liệu'],
  ['post', 'posts', 'Quản lý bài viết'],
])('preserves list filters when returning from %s review', (kind, section, label) => {
  const listState = { filters: { statusFilter: 'PENDING', query: 'Spring', page: 2 }, scrollY: 300 }
  render(<MemoryRouter initialEntries={[{ pathname: `/admin/${section}/item-1/review`, state: { listState } }]}>
    <AdminBreadcrumbs kind={kind} id="item-1" title="Nội dung đang xem" review />
    <Location />
  </MemoryRouter>)
  const nav = within(screen.getByRole('navigation', { name: 'Đường dẫn điều hướng' }))
  expect(nav.getByText(kind === 'post' ? 'Kiểm duyệt bài viết' : 'Kiểm duyệt tài liệu')).toHaveAttribute('aria-current', 'page')
  expect(nav.getAllByRole('listitem')).toHaveLength(2)
  fireEvent.click(nav.getByRole('link', { name: label }))
  expect(JSON.parse(screen.getByTestId('location').textContent)).toEqual({
    path: `/admin/${section}?status=PENDING`, state: listState,
  })
})

it('prevents navigation while a moderation decision is being saved', () => {
  render(<MemoryRouter initialEntries={['/admin/posts/item-1/review']}>
    <AdminBreadcrumbs kind="post" id="item-1" title="Bài viết" review disabled />
    <Location />
  </MemoryRouter>)
  const link = screen.getByRole('link', { name: 'Quản lý bài viết' })
  expect(link).toHaveAttribute('aria-disabled', 'true')
  fireEvent.click(link)
  expect(JSON.parse(screen.getByTestId('location').textContent).path).toBe('/admin/posts/item-1/review')
})
