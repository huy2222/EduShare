export const catalogPermissions = (prefix) =>
  ['VIEW', 'CREATE', 'UPDATE', 'DELETE'].map((op) => prefix + '_' + op)
export const sectionPermissions = {
  overview: ['OVERVIEW_VIEW'],
  // DOCUMENT_VIEW is intentionally excluded: normal users need it for their
  // own document workspace, but it must not grant access to moderation.
  documents: ['DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY'],
  posts: ['POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE'],
  quizzes: ['QUIZ_HIDE'],
  reports: ['REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE'],
  users: ['USER_VIEW', 'USER_ROLE_ASSIGN', 'USER_BAN'],
  faculties: [
    'CATALOG_VIEW',
    'CATALOG_MANAGE',
    ...catalogPermissions('FACULTY'),
    ...catalogPermissions('MAJOR'),
  ],
  subjects: [
    'CATALOG_VIEW',
    'CATALOG_MANAGE',
    ...catalogPermissions('SUBJECT'),
  ],
  access: [
    'ACCESS_ROLE_VIEW',
    'ACCESS_ROLE_CREATE',
    'ACCESS_ROLE_UPDATE',
    'ACCESS_ROLE_DELETE',
    'PERMISSION_MANAGE',
  ],
}
export const hasPermission = (user, ...codes) =>
  user?.roles?.includes('ADMIN') ||
  codes.some((code) => user?.permissions?.includes(code))
export const canEnterAdmin = (user) =>
  Object.values(sectionPermissions).some((codes) =>
    hasPermission(user, ...codes),
  )
export const canSeeAdminNotifications = (user) =>
  hasPermission(
    user,
    'DOCUMENT_APPROVE',
    'DOCUMENT_REJECT',
    'APPROVE_DOCUMENT',
    'POST_APPROVE',
    'POST_REJECT',
    'APPROVE_POST',
    'REPORT_VIEW',
    'REPORT_REVIEW',
    'REPORT_RESOLVE',
  )
export const canRestoreReportTarget = (user, targetType) => {
  if (!targetType) return false
  if (targetType === 'DOCUMENT') return hasPermission(user, 'REPORT_RESOLVE', 'DOCUMENT_HIDE')
  if (targetType === 'POST') return hasPermission(user, 'REPORT_RESOLVE', 'POST_HIDE')
  if (targetType === 'QUIZ') return hasPermission(user, 'REPORT_RESOLVE', 'QUIZ_HIDE')
  if (targetType === 'COMMENT' || targetType === 'POST_COMMENT') {
    return hasPermission(user, 'REPORT_RESOLVE', 'COMMENT_MODERATE')
  }
  return false
}
