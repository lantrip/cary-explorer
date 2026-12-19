// The typed text, kept in memory so closing the dialog does not lose it. Starts from the copy saved before signing in, if any.
import { create } from 'zustand'
import { DRAFT_KEY } from './requestStore'
import { EMPTY_DRAFT, type Draft } from './form'
import { takeDraft } from './draft'

function restored(): Draft | null {
  try {
    return takeDraft(window.sessionStorage, DRAFT_KEY)
  } catch {
    return null
  }
}

export const useDraftStore = create<Draft>(() => restored() ?? EMPTY_DRAFT)
export const patchDraft = (p: Partial<Draft>) => useDraftStore.setState(p)
export const resetDraft = () => useDraftStore.setState(EMPTY_DRAFT)
