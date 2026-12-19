// App entry point: mounts the React tree and loads global styles. With sign-in on, finishes a sign-in return before the app mounts.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/fraunces'
import './index.css'
import App from './app/App'
import { ErrorBoundary } from './app/ErrorBoundary'
import { authConfig } from './features/auth/authConfig'
import { finishCallback, startAuth } from './features/auth/authStore'
import { CALLBACK_PATH } from './features/auth/paths'

const root = document.getElementById('root')!

function mount() {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
}

if (authConfig && window.location.pathname === CALLBACK_PATH) {
  // Plain DOM on purpose: the app must not mount until the address is clean and the exchange is done.
  const note = document.createElement('p')
  note.setAttribute('role', 'status')
  note.className = 'p-6 text-ink-soft'
  note.textContent = 'Signing you in…'
  root.append(note)
  void finishCallback().then(() => {
    mount()
    void startAuth()
  })
} else {
  mount()
  if (authConfig) void startAuth()
}
