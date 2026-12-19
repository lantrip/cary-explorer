// Whether the request form exists and is open. Tiny on purpose: it lands in the main chunk, the form itself loads on first open.
import { create } from 'zustand'
import { authConfig } from '../auth/authConfig'

export const requestEnabled = authConfig !== null
export const DRAFT_KEY = 'cary.request.draft'

// A draft saved before leaving to sign in means the form reopens on return (the form reads and deletes it).
function hasSavedDraft(): boolean {
  try {
    return requestEnabled && window.sessionStorage.getItem(DRAFT_KEY) !== null
  } catch {
    return false
  }
}

export const useRequestStore = create<{ open: boolean }>(() => ({ open: hasSavedDraft() }))
export const openRequest = () => useRequestStore.setState({ open: true })
export const closeRequest = () => useRequestStore.setState({ open: false })
