import { apiGet } from './apiClient'

const CATALOG_TTL = 5 * 60 * 1000
let catalogCache = null
let catalogRequest = null

export function getAcademicCatalog() {
  if (catalogCache && Date.now() - catalogCache.time < CATALOG_TTL) {
    return Promise.resolve(catalogCache.value)
  }
  if (catalogRequest) return catalogRequest
  catalogRequest = apiGet('/academic/faculties')
    .then((response) => {
      catalogCache = { time: Date.now(), value: response }
      return response
    })
    .finally(() => { catalogRequest = null })
  return catalogRequest
}

export function clearAcademicCatalogCache() {
  catalogCache = null
}
