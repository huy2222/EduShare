import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import AdminVisibilityAction from './AdminVisibilityAction'
import { moderateDocument, moderatePost } from '../services/adminApi'

vi.mock('../services/adminApi', () => ({ moderateDocument: vi.fn(), moderatePost: vi.fn() }))

beforeEach(() => {
  vi.resetAllMocks()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

it.each([
  ['post', false], ['post', true], ['document', false], ['document', true],
])('records a reason and confirms visibility changes for %s, hidden=%s', async (kind, hidden) => {
  const request = kind === 'post' ? moderatePost : moderateDocument
  let finish
  request.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
  const onSuccess = vi.fn()
  render(<AdminVisibilityAction kind={kind} item={{ id: 'item-1', versionId: 'version-1', title: 'Nội dung kiểm thử' }}
    hidden={hidden} onSuccess={onSuccess} />)
  fireEvent.click(screen.getByRole('button'))
  const submit = screen.getByRole('button', { name: hidden ? 'Xác nhận khôi phục' : 'Xác nhận ẩn' })
  expect(submit).toBeDisabled()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Đã kiểm tra nội dung  ' } })
  fireEvent.click(submit)
  expect(request).toHaveBeenCalledTimes(1)
  const args = ['item-1', hidden ? 'RESTORED' : 'HIDDEN', 'Đã kiểm tra nội dung']
  if (kind === 'post') args.push('version-1')
  expect(request).toHaveBeenCalledWith(...args)
  expect(onSuccess).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Đang xử lý…' })).toBeDisabled()
  finish({})
  await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce())
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('keeps the reason and allows retry when hiding fails', async () => {
  moderateDocument.mockRejectedValueOnce(new Error('Không thể ẩn tài liệu.')).mockResolvedValueOnce({})
  const onSuccess = vi.fn()
  render(<AdminVisibilityAction kind="document" item={{ id: 'doc-1' }} onSuccess={onSuccess} />)
  fireEvent.click(screen.getByRole('button', { name: 'Ẩn tài liệu' }))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Lý do cần lưu' } })
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ẩn' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể ẩn tài liệu.')
  expect(screen.getByRole('textbox')).toHaveValue('Lý do cần lưu')
  expect(onSuccess).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ẩn' }))
  await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce())
})
