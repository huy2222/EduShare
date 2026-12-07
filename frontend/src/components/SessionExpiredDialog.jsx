import { useRef } from 'react'
import '../styles/session-expired.css'

export default function SessionExpiredDialog({ onLoginAgain }) {
  const button = useRef(null)

  return (
    <div className="session-expired-backdrop">
      <section
        className="session-expired-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="session-expired-title"
        aria-describedby="session-expired-description"
        onKeyDown={(event) => {
          if (event.key === 'Tab') {
            event.preventDefault()
            button.current?.focus()
          }
        }}
      >
        <div className="session-expired-icon" aria-hidden="true">!</div>
        <h1 id="session-expired-title">Phiên đăng nhập của bạn đã hết hạn</h1>
        <p id="session-expired-description">
          Hãy đăng nhập lại để tiếp tục sử dụng dịch vụ. Bạn sẽ trở về trang đang sử dụng sau khi đăng nhập.
        </p>
        <button ref={button} autoFocus type="button" onClick={onLoginAgain}>
          Đăng nhập lại
        </button>
      </section>
    </div>
  )
}
