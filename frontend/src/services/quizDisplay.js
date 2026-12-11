const numberFormatter = new Intl.NumberFormat('vi-VN')

export const difficultyLabels = {
  BASIC: 'Cơ bản',
  INTERMEDIATE: 'Trung bình',
  ADVANCED: 'Nâng cao',
}

export const questionTypeLabels = {
  SINGLE_CHOICE: 'Một đáp án đúng',
  MULTIPLE_CHOICE: 'Nhiều đáp án đúng',
  TRUE_FALSE: 'Đúng / Sai',
}

export const visibilityLabels = {
  PUBLIC: 'Công khai',
  PRIVATE: 'Riêng tư',
}

export const statusLabels = {
  DRAFT: 'Bản nháp',
  PUBLISHED: 'Đã xuất bản',
  HIDDEN: 'Đã ẩn',
}

export const modeLabels = {
  PRACTICE: 'Ôn tập',
  EXAM: 'Thi thử',
}

export function formatQuizNumber(value) {
  return numberFormatter.format(Number(value) || 0)
}

export function formatQuizDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export function formatQuizDuration(seconds) {
  if (!seconds || seconds <= 0) return 'Không giới hạn'
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  if (mins >= 60) {
    const hours = Math.floor(mins / 60)
    const remMins = mins % 60
    return remMins > 0 ? `${hours} giờ ${remMins} phút` : `${hours} giờ`
  }
  if (mins > 0 && secs === 0) return `${mins} phút`
  if (mins > 0) return `${mins} phút ${secs} giây`
  return `${secs} giây`
}

export function formatTimer(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const pad = (n) => String(n).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
}
