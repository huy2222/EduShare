import { describe, expect, it } from 'vitest'
import { documentTypeOptions, getAcademicYearOptions } from './documentDisplay'

describe('document metadata choices', () => {
  it('lists each document type separately', () => {
    expect(documentTypeOptions).toContainEqual({ value: 'TEXTBOOK', label: 'Giáo trình' })
    expect(documentTypeOptions).toContainEqual({ value: 'COURSE_OUTLINE', label: 'Đề cương' })
    expect(documentTypeOptions).toHaveLength(10)
  })

  it('lists academic years from the current year back to 2000', () => {
    const years = getAcademicYearOptions(2026)
    expect(years.slice(0, 3)).toEqual(['2026-2027', '2025-2026', '2024-2025'])
    expect(years.at(-1)).toBe('2000-2001')
  })
})
