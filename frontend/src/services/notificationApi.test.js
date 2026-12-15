import { describe, expect, it } from 'vitest'
import { resolveNotificationLink } from './notificationApi'

describe('notification targets', () => {
  it.each([
    ['DOCUMENT', 'document-1', '/documents/document-1'],
    ['POST', 'post-1', '/posts/post-1'],
    ['QUIZ', 'quiz-1', '/quizzes/quiz-1'],
  ])('opens the canonical %s target without legacy IDs', (targetType, targetId, to) => {
    expect(resolveNotificationLink({ targetType, targetId })).toMatchObject({ to })
  })

  it('uses the canonical document target when a legacy ID differs', () => {
    expect(resolveNotificationLink({ targetType: 'DOCUMENT', targetId: 'current', documentId: 'old' }))
      .toMatchObject({ to: '/documents/current' })
  })

  it('keeps links from older notification payloads working', () => {
    expect(resolveNotificationLink({ documentId: 'old-document' })).toMatchObject({ to: '/documents/old-document' })
    expect(resolveNotificationLink({ postId: 'old-post' })).toMatchObject({ to: '/posts/old-post' })
  })

  it('preserves friend notification destinations', () => {
    expect(resolveNotificationLink({ type: 'FRIEND_REQUEST_RECEIVED', targetType: 'USER', targetId: 'friend' }))
      .toMatchObject({ to: '/friends?tab=incoming' })
    expect(resolveNotificationLink({ type: 'FRIEND_REQUEST_ACCEPTED', actorId: 'friend' }))
      .toMatchObject({ to: '/users/friend' })
  })
})
