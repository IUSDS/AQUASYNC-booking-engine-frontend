import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/index.css'
import App from './App.jsx'

// A new deployment replaces the files a tab opened before it still names, so
// the next screen it asks for is gone. Load the new version, once: if the
// screen is missing for another reason, reloading again wouldn't bring it.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('aquasync:reloaded') ?? 0)
  if (Date.now() - last < 60000) return
  sessionStorage.setItem('aquasync:reloaded', String(Date.now()))
  event.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
