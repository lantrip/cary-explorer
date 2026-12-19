// The sign-in callback, with the browser and the library passed in so it can be tested in Node.
import { CALLBACK_PATH, safeReturnPath } from './paths'

export const MSG_CANCELLED = 'Sign-in was cancelled.'
export const MSG_FAILED = 'Sign-in did not work. Please try again.'

export interface CallbackDeps<T> {
  href: string
  replace: (url: string) => void
  exchange: (href: string) => Promise<T>
  /** Reads and removes the return address saved before leaving; null when there is none. */
  takeReturn: () => string | null
}
export interface CallbackResult<T> {
  path: string
  message: string | null
  result: T | null
}

export async function runCallback<T>(d: CallbackDeps<T>): Promise<CallbackResult<T>> {
  // First, before anything is loaded: the one-time code and state must not stay in the address bar or history.
  d.replace(CALLBACK_PATH)
  let denied = false
  try {
    denied = new URL(d.href).searchParams.get('error') === 'access_denied'
  } catch {
    // An unreadable address just takes the generic failure path below.
  }
  let result: T | null = null
  try {
    result = await d.exchange(d.href)
  } catch {
    // Handled below, after the return address is taken.
  }
  const path = safeReturnPath(d.takeReturn())
  d.replace(path)
  return { path, message: result ? null : denied ? MSG_CANCELLED : MSG_FAILED, result }
}
