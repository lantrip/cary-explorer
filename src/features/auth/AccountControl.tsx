// Sign in / sign out control and the sign-in message. Renders nothing unless sign-in is built in.
import { ACTION_BUTTON } from '../../lib/styles'
import { authConfig } from './authConfig'
import { signIn, signOut, useAuthStore } from './authStore'

export function AccountControl() {
  const { status, username, isAdmin } = useAuthStore()
  if (!authConfig) return null
  return (
    // Signed in: a full-width row on phones (name shrinks, button stays at the right), back to its natural width on desktop.
    <div className={`flex min-w-0 items-center gap-2 text-sm text-ink-soft ${status === 'signedIn' ? 'w-full desk:w-auto' : ''}`}>
      {status === 'signedIn' ? (
        <>
          <span className="min-w-0 flex-1 truncate desk:max-w-[16rem] desk:flex-none" title={username ?? undefined}>
            Signed in as {username}
          </span>
          {isAdmin && <span className="shrink-0 rounded-lg bg-subtle px-2 py-0.5 text-xs font-semibold text-forest">Admin</span>}
          <button type="button" onClick={() => void signOut()} className={`shrink-0 ${ACTION_BUTTON}`}>
            Sign out
          </button>
        </>
      ) : (
        <button type="button" disabled={status === 'redirecting'} onClick={() => void signIn()} className={`${ACTION_BUTTON} disabled:opacity-60`}>
          {status === 'redirecting' ? 'Opening sign-in…' : 'Sign in'}
        </button>
      )}
    </div>
  )
}

/** Shown once for the whole app, so a message is announced once however many controls are on screen. */
export function AuthMessage({ inDialog = false }: { inDialog?: boolean }) {
  const message = useAuthStore((s) => s.message)
  if (!authConfig || !message) return null
  // The modal dialog sits in the browser's top layer, so inside it the message is a bar at its bottom, not a fixed toast.
  const place = inDialog ? 'shrink-0 border-t' : 'fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-card border shadow-lg'
  return (
    <div className={`flex items-center justify-between gap-3 border-line bg-white p-3 text-sm text-ink ${place}`}>
      <p role="status">{message}</p>
      <button type="button" onClick={() => useAuthStore.setState({ message: null })} className={`shrink-0 ${ACTION_BUTTON}`}>
        Dismiss
      </button>
    </div>
  )
}
