import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { getChatAttachmentUrl } from '../services/chatApi'
import {
  dedupeMessages,
  formatChatTimeValue,
  formatFileSize,
  formatMessageDividerTime,
  getBubbleGroupPosition,
  getInitials,
  shouldShowTimeDivider,
} from '../services/chatFormat'
import { difficultyLabels } from '../services/quizDisplay'

function DocumentIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  )
}

function QuizIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  )
}

export default function ChatMessageList({
  messages,
  peer,
  latestSeenMessageId,
  loading = false,
  hasMore = false,
  onLoadMore,
  onRecall,
  onOpenImage,
  compact = false,
  endRef,
}) {
  const uniqueMessages = useMemo(() => dedupeMessages(messages), [messages])

  if (loading && uniqueMessages.length === 0) {
    return <div className="chat-empty-small">Đang tải tin nhắn...</div>
  }

  if (uniqueMessages.length === 0) {
    return (
      <div className="chat-empty-small">
        Hãy gửi lời chào đầu tiên hoặc chia sẻ tài liệu học tập!
      </div>
    )
  }

  return (
    <>
      {hasMore && (
        <button
          type="button"
          className="social-btn social-btn--ghost social-btn--sm chat-load-more"
          disabled={loading}
          onClick={onLoadMore}
        >
          {loading ? 'Đang tải...' : 'Tải tin cũ hơn'}
        </button>
      )}

      {uniqueMessages.map((msg, index) => {
        const prev = index > 0 ? uniqueMessages[index - 1] : null
        const showDivider = shouldShowTimeDivider(prev, msg)
        const groupPos = getBubbleGroupPosition(uniqueMessages, index)
        const showPeerAvatar = !msg.mine && (groupPos === 'single' || groupPos === 'last')

        return (
          <div key={msg.id} className="chat-msg-block">
            {showDivider && (
              <div className="chat-time-divider">
                <span>{formatMessageDividerTime(msg.createdAt)}</span>
              </div>
            )}

            <div className={`chat-msg-row ${msg.mine ? 'is-mine' : 'is-theirs'} is-group-${groupPos}`}>
              <div className="chat-msg-bubble-wrap">
                {!msg.mine && (
                  showPeerAvatar ? (
                    <span className="chat-avatar chat-avatar--msg">
                      {msg.senderAvatarUrl || peer?.avatarUrl ? (
                        <img src={msg.senderAvatarUrl || peer?.avatarUrl} alt={msg.senderName} />
                      ) : (
                        getInitials(msg.senderName)
                      )}
                    </span>
                  ) : (
                    <span className="chat-avatar-spacer" aria-hidden="true" />
                  )
                )}

                <div
                  className={`chat-msg-bubble${msg.recalled ? ' is-recalled' : ''}`}
                  title={formatChatTimeValue(msg.createdAt)}
                >
                  {msg.recalled ? (
                    <span>Tin nhắn đã được thu hồi</span>
                  ) : (
                    <>
                      {msg.content && <div>{msg.content}</div>}

                      {msg.attachmentUrl && (
                        <button
                          type="button"
                          className="chat-msg-image-btn"
                          aria-label="Phóng to ảnh"
                          onClick={() => onOpenImage(getChatAttachmentUrl(msg.attachmentUrl))}
                        >
                          <img
                            className="chat-msg-image"
                            src={getChatAttachmentUrl(msg.attachmentUrl)}
                            alt={msg.attachmentFileName || 'Ảnh đính kèm'}
                          />
                        </button>
                      )}

                      {msg.sharedDocument && (
                        msg.sharedDocument.available ? (
                          <Link className="chat-share-card" to={`/documents/${msg.sharedDocument.id}`}>
                            <span className="chat-share-card__icon"><DocumentIcon /></span>
                            <div className="chat-share-card__body">
                              <div className="chat-share-card__kind">Tài liệu</div>
                              <div className="chat-share-card__title">{msg.sharedDocument.title}</div>
                              <div className="chat-share-card__meta">
                                {[
                                  msg.sharedDocument.subjectCode,
                                  msg.sharedDocument.fileType,
                                  formatFileSize(msg.sharedDocument.fileSize),
                                ].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                          </Link>
                        ) : (
                          <div className="chat-share-card chat-share-card--unavailable">
                            <span className="chat-share-card__icon"><DocumentIcon /></span>
                            <div className="chat-share-card__body">
                              <div className="chat-share-card__kind">Tài liệu</div>
                              <div className="chat-share-card__title">Tài liệu không còn khả dụng</div>
                            </div>
                          </div>
                        )
                      )}

                      {msg.sharedQuiz && (
                        msg.sharedQuiz.available ? (
                          <Link className="chat-share-card" to={`/quizzes/${msg.sharedQuiz.id}`}>
                            <span className="chat-share-card__icon"><QuizIcon /></span>
                            <div className="chat-share-card__body">
                              <div className="chat-share-card__kind">Bộ Quiz</div>
                              <div className="chat-share-card__title">{msg.sharedQuiz.title}</div>
                              <div className="chat-share-card__meta">
                                {[
                                  msg.sharedQuiz.subjectCode,
                                  `${msg.sharedQuiz.questionCount || 0} câu`,
                                  difficultyLabels[msg.sharedQuiz.difficulty] || msg.sharedQuiz.difficulty,
                                ].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                          </Link>
                        ) : (
                          <div className="chat-share-card chat-share-card--unavailable">
                            <span className="chat-share-card__icon"><QuizIcon /></span>
                            <div className="chat-share-card__body">
                              <div className="chat-share-card__kind">Bộ Quiz</div>
                              <div className="chat-share-card__title">Bộ Quiz không còn khả dụng</div>
                            </div>
                          </div>
                        )
                      )}
                    </>
                  )}
                </div>

                {onRecall && (
                  <button
                    type="button"
                    className="chat-recall-btn"
                    title={msg.mine && !msg.recalled ? 'Thu hồi hoặc gỡ tin nhắn' : 'Gỡ tin nhắn ở phía bạn'}
                    aria-label={msg.mine && !msg.recalled ? 'Thu hồi hoặc gỡ tin nhắn' : 'Gỡ tin nhắn ở phía bạn'}
                    onClick={() => onRecall(msg)}
                  >
                    {msg.mine && !msg.recalled ? 'Thu hồi' : 'Gỡ'}
                  </button>
                )}
              </div>

              {msg.id === latestSeenMessageId && (
                <div className="chat-seen-row" aria-label="Đã xem">
                  {compact && peer?.avatarUrl ? (
                    <img className="chat-seen-avatar" src={peer.avatarUrl} alt="Đã xem" title="Đã xem" />
                  ) : (
                    <span className="chat-seen-tag">Đã xem</span>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      })}
      <div ref={endRef} />
    </>
  )
}
