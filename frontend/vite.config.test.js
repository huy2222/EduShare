import { describe, expect, it } from 'vitest'
import config from './vite.config'

describe('API proxy', () => {
  const rewrite = config({ mode: 'test' }).server.proxy['/api'].rewrite

  it('adds the API version only once for image previews', () => {
    const preview = '/posts/images/upload-id/preview'
    expect(rewrite(`/api${preview}`)).toBe(`/edushare/api/v1${preview}`)
    expect(rewrite(`/api/v1${preview}`)).toBe(`/edushare/api/v1${preview}`)
  })
})
