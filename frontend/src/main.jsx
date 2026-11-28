import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles/global.css'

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
