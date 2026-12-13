import { useEffect, useState } from 'react'

const AVATAR_TONES = ['blue', 'indigo', 'teal', 'emerald', 'amber', 'rose']

export function getUserInitials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'ES'
  if (words.length === 1) return words[0].slice(0, 1).toUpperCase()
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
}

export function getAvatarTone(name) {
  const text = String(name || '').trim()
  if (!text) return 'blue'
  let sum = 0
  for (let i = 0; i < text.length; i += 1) {
    sum += text.charCodeAt(i)
  }
  return AVATAR_TONES[sum % AVATAR_TONES.length]
}

export default function UserAvatar({
  name = 'Thành viên EduShare',
  avatarUrl = '',
  size = 'md',
  className = '',
  online = false,
}) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [avatarUrl])

  const tone = getAvatarTone(name)
  const initials = getUserInitials(name)

  return (
    <span className={`ed-avatar ed-avatar--${size} ed-avatar--${tone} ${className}`.trim()}>
      {avatarUrl && !failed ? (
        <img
          src={avatarUrl}
          alt={`Ảnh đại diện của ${name}`}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="ed-avatar__initials" aria-hidden="true">{initials}</span>
      )}
      {online && <i className="ed-avatar__status" aria-label="Đang trực tuyến" />}
    </span>
  )
}
