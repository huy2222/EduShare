import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiGet } from './apiClient'
import { clearSubjectsCache, getSubjects } from './subjectApi'

vi.mock('./apiClient', () => ({ apiGet: vi.fn(), apiDelete: vi.fn(), apiPutJson: vi.fn() }))

describe('followed subjects cache', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearSubjectsCache()
  })

  it('does not restore old account data from an in-flight request after cache clearing', async () => {
    let finishOld
    apiGet.mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve }))
      .mockResolvedValueOnce({ result: ['new account'] })

    const oldRequest = getSubjects({}, true)
    clearSubjectsCache()
    const newResponse = await getSubjects({}, true)
    finishOld({ result: ['old account'] })
    await oldRequest

    expect((await getSubjects({}, true)).result).toEqual(['new account'])
    expect(newResponse.result).toEqual(['new account'])
    expect(apiGet).toHaveBeenCalledTimes(2)
  })
})
