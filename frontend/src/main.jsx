import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { BrowserRouter } from 'react-router-dom'
import './styles/utex-tokens.css'
import './styles/utex-components.css'
import './styles/global.css'
import App from './App'
import './styles/utex-overrides.css'

if (typeof document !== 'undefined') {
  document.documentElement.removeAttribute('data-theme')
}
try {
  window.localStorage.removeItem('edushare.theme')
} catch {
  // Ignore storage access failures.
}

const application = (
  <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </GoogleOAuthProvider>
)

const enableStrictMode = import.meta.env.VITE_ENABLE_STRICT_MODE === 'true'
createRoot(document.getElementById('root')).render(
  enableStrictMode ? <StrictMode>{application}</StrictMode> : application,
)
