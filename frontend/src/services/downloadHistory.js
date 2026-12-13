const STORAGE_KEY = 'edushare.downloadHistory'
const MAX_HISTORY_ITEMS = 50

export function getDownloadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && item.id)
      .sort((a, b) => new Date(b.downloadedAt || 0).getTime() - new Date(a.downloadedAt || 0).getTime())
  } catch {
    return []
  }
}

export function recordDownloadEntry(entry) {
  if (!entry || !entry.id) return []
  const fileName = entry.fileName || entry.title || 'tai-lieu'
  const extMatch = String(fileName).match(/\.([a-z0-9]+)$/i)
  const inferredType = entry.fileType || (extMatch ? extMatch[1].toUpperCase() : 'FILE')
  const normalized = {
    id: entry.id,
    title: entry.title || fileName,
    fileName,
    fileType: String(inferredType).toUpperCase(),
    fileSize: typeof entry.fileSize === 'number' ? entry.fileSize : null,
    subjectCode: entry.subjectCode || '',
    subjectName: entry.subjectName || '',
    downloadedAt: entry.downloadedAt || new Date().toISOString(),
  }
  const existing = getDownloadHistory().filter((item) => item.id !== normalized.id)
  const next = [normalized, ...existing].slice(0, MAX_HISTORY_ITEMS)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
  return next
}

export function removeDownloadEntry(id) {
  const next = getDownloadHistory().filter((item) => item.id !== id)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage errors.
  }
  return next
}

export function clearDownloadHistory() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
  return []
}
