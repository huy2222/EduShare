import { apiDelete, apiGet, apiPutJson } from './apiClient'

const SUBJECTS_TTL = 2 * 60 * 1000
const subjectsCache = new Map()
const subjectsRequests = new Map()
let cacheGeneration = 0

export function getSubjects(filters = {}, followedOnly = false) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => { if (value !== '' && value != null) params.set(key, value) })
  const key = `${followedOnly ? 'me' : 'public'}:${params.toString()}`
  const cached = subjectsCache.get(key)
  if (cached && Date.now() - cached.time < SUBJECTS_TTL) return Promise.resolve(cached.value)
  if (subjectsRequests.has(key)) return subjectsRequests.get(key)
  const generation = cacheGeneration
  const request = apiGet(`/library/${followedOnly ? 'me/' : ''}subjects?${params}`, followedOnly ? undefined : { credentials: 'omit' })
    .then((response) => {
      if (generation === cacheGeneration) subjectsCache.set(key, { time: Date.now(), value: response })
      return response
    })
    .finally(() => { if (subjectsRequests.get(key) === request) subjectsRequests.delete(key) })
  subjectsRequests.set(key, request)
  return request
}

export function clearSubjectsCache() {
  cacheGeneration += 1
  subjectsCache.clear()
  subjectsRequests.clear()
}

export const getSubject = (id) => apiGet(`/library/subjects/${encodeURIComponent(id)}`, { credentials: 'omit' })
export const getFollowedSubjectIds = () => apiGet('/library/me/subject-follows')
export function setSubjectFollow(id, followed) {
  const path = `/library/me/subjects/${encodeURIComponent(id)}/follow`
  return (followed ? apiPutJson(path, {}) : apiDelete(path)).finally(clearSubjectsCache)
}
