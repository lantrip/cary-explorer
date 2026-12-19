// "Request inclusion" dialog, loaded on first open. A native modal <dialog> gives the focus trap, inert background and Escape.
// A click on the backdrop does not close it, so a stray tap never throws away typing.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ACTION_BUTTON, TEXT_LINK } from '../../lib/styles'
import { MAP_PATH } from '../../lib/route'
import { useAppStore } from '../../store/useAppStore'
import { apiFetch } from '../auth/api'
import { AuthMessage } from '../auth/AccountControl'
import { signIn, useAuthStore } from '../auth/authStore'
import { usePlaces } from '../places/usePlaces'
import { saveDraft } from './draft'
import { patchDraft, resetDraft, useDraftStore } from './draftStore'
import { findDuplicates } from './duplicates'
import { Field, Group } from './RequestFields'
import { CATEGORIES, FIELD_ORDER, fieldId, MSG_OUTSIDE, buildPayload, inCoverage, normaliseWebsite, parseNeedsSignIn, validate, LIMITS, type Errors, type FieldName, type Kind, type LonLat } from './form'
import { PointPicker } from './PointPicker'
import { DRAFT_KEY, closeRequest } from './requestStore'
import { failureFrom, type Failure } from './serverErrors'

const needsSignIn = parseNeedsSignIn(import.meta.env.VITE_SUBMIT_NEEDS_SIGN_IN)
const LABELS: Record<FieldName, string> = {
  kind: 'What is it?', title: 'Name', category: 'Category', address: 'Address', point: 'Point on the map', website: 'Website',
  description: 'Short description', reason: 'Why should it be included?', contactName: 'Your name', contactEmail: 'Your email',
}
const PRIMARY =
  'inline-flex min-h-11 items-center justify-center rounded-control bg-forest px-5 text-sm font-semibold text-white hover:bg-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2 disabled:opacity-60'
const P = 'text-[14px] leading-relaxed text-ink-soft'
type Note = Pick<Failure, 'message' | 'summary'>
const NO_NOTE: Note = { message: '', summary: [] }

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms)
    return () => window.clearTimeout(t)
  }, [value, ms])
  return v
}

const focusFirst = (bad: Errors) => {
  const name = FIELD_ORDER.find((f) => bad[f])
  if (name) document.getElementById(fieldId(name))?.focus()
}

export default function RequestDialog() {
  const draft = useDraftStore()
  const auth = useAuthStore((s) => s.status)
  const openAbout = useAppStore((s) => s.openAbout)
  const { places } = usePlaces()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const doneRef = useRef<HTMLHeadingElement>(null)
  const sendRef = useRef<HTMLButtonElement>(null)
  // Where focus goes once the form is back and enabled: the send button after a failed send, the name after "Send another".
  const refocus = useRef<'send' | 'title' | null>(null)
  const busy = useRef(false)
  const [errors, setErrors] = useState<Errors>({})
  const [note, setNote] = useState<Note>(NO_NOTE)
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [trap, setTrap] = useState('')
  const [showMap, setShowMap] = useState(draft.point !== null)
  const [focusMap, setFocusMap] = useState(false)
  const sending = status === 'sending'
  const mustSignIn = needsSignIn && auth !== 'signedIn'
  const name = useDebounced(draft.title, 300)
  const similar = useMemo(() => findDuplicates(name, draft.point, places), [name, draft.point, places])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const active = document.activeElement
    const opener = active instanceof HTMLElement && active !== document.body ? active : null
    if (!dialog.open) dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    // Back from the sign-in page restores this page with its text; the saved copy must not wait for another visit.
    const forget = (e: PageTransitionEvent) => e.persisted && window.sessionStorage.removeItem(DRAFT_KEY)
    window.addEventListener('pageshow', forget)
    return () => {
      window.removeEventListener('pageshow', forget)
      if (dialog.open) dialog.close()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (status === 'sent') doneRef.current?.focus()
    else if (status === 'idle' && refocus.current) {
      if (refocus.current === 'send') sendRef.current?.focus()
      else document.getElementById(fieldId('title'))?.focus()
      refocus.current = null
    }
  }, [status])

  /** Changes the text and clears the error shown on that field (the address and the point answer to each other). */
  const edit = (patch: Partial<typeof draft>, ...fields: FieldName[]) => {
    patchDraft(patch)
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !fields.includes(k as FieldName))))
  }
  const setKind = (kind: Kind) => edit({ kind, category: CATEGORIES[kind].includes(draft.category) ? draft.category : '' }, 'kind', 'category')
  const pickPoint = (p: LonLat | null) => {
    if (p && !inCoverage(p)) setErrors((e) => ({ ...e, point: MSG_OUTSIDE }))
    else edit({ point: p }, 'point', 'address')
  }

  async function startSignIn() {
    saveDraft(window.sessionStorage, DRAFT_KEY, draft)
    await signIn()
    // Still here and not leaving: the copy is not needed.
    if (useAuthStore.getState().status !== 'redirecting') window.sessionStorage.removeItem(DRAFT_KEY)
  }

  async function send(e: FormEvent) {
    e.preventDefault()
    if (busy.current || mustSignIn) return
    const bad = validate(draft)
    if (Object.keys(bad).length) {
      setErrors(bad)
      setNote({ message: 'Your request was not sent. Please check these items.', summary: [] })
      focusFirst(bad)
      return
    }
    busy.current = true
    setStatus('sending')
    setErrors({})
    setNote(NO_NOTE)
    let fail: Failure
    try {
      const res = await apiFetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(draft, trap)),
      })
      if (res.ok) {
        resetDraft()
        setTrap('')
        setShowMap(false)
        busy.current = false
        setStatus('sent')
        return
      }
      fail = failureFrom(res.status, await res.json().catch(() => null))
    } catch {
      fail = failureFrom(null, null)
    }
    busy.current = false
    setStatus('idle')
    setErrors(fail.fields)
    setNote({ message: fail.message, summary: fail.summary })
    if (Object.keys(fail.fields).length) focusFirst(fail.fields)
    else refocus.current = 'send'
  }

  const lines = [...FIELD_ORDER.filter((f) => errors[f]).map((f) => `${LABELS[f]}: ${errors[f]}`), ...note.summary]
  const fieldProps = (f: Exclude<FieldName, 'kind' | 'point'>) => ({
    name: f,
    label: LABELS[f],
    value: draft[f],
    error: errors[f],
    onChange: (v: string) => edit({ [f]: v }, f),
  })

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="request-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!sending) closeRequest()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-1rem))] overflow-hidden rounded-card border border-line bg-panel p-0 text-ink shadow-lg backdrop:bg-black/40"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 desk:px-5">
          <h2 id="request-title" className="font-display text-[22px] leading-tight font-semibold text-ink">
            Request inclusion
          </h2>
          <button type="button" data-autofocus disabled={sending} onClick={closeRequest} className={`${ACTION_BUTTON} shrink-0 disabled:opacity-60`}>
            Close
          </button>
        </div>

        {status === 'sent' ? (
          <div className="space-y-4 overflow-y-auto px-4 py-5 desk:px-5">
            <h3 ref={doneRef} tabIndex={-1} className="font-display text-lg font-semibold text-ink focus:outline-none">
              Request sent
            </h3>
            <p role="status" className={P}>
              Thank you. The team will review it before anything appears on the map.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={ACTION_BUTTON} onClick={() => {
                  refocus.current = 'title'
                  setStatus('idle')
                }}>
                Send another
              </button>
              <button type="button" className={ACTION_BUTTON} onClick={closeRequest}>
                Close
              </button>
            </div>
          </div>
        ) : (
          <form noValidate onSubmit={(e) => void send(e)} className="min-h-0 space-y-5 overflow-y-auto px-4 py-5 desk:px-5">
            <p className={P}>Tell the team about a place or a private business that is missing from the map.</p>
            {mustSignIn && (
              <div className="flex flex-wrap items-center gap-3 rounded-control border border-line bg-subtle p-3">
                <p className="text-sm font-medium text-ink">You need to sign in to send a request.</p>
                <button type="button" disabled={auth === 'redirecting'} onClick={() => void startSignIn()} className={`${ACTION_BUTTON} disabled:opacity-60`}>
                  Sign in
                </button>
              </div>
            )}
            <Group legend="What is it?">
              <div className="flex flex-wrap gap-x-6">
                {(['place', 'business'] as const).map((k) => (
                  <label key={k} className="flex min-h-11 items-center gap-2 text-base desk:text-sm">
                    <input type="radio" name="kind" id={k === 'place' ? fieldId('kind') : undefined} checked={draft.kind === k} onChange={() => setKind(k)} className="size-5 accent-forest" />
                    {k === 'place' ? 'Place' : 'Private business'}
                  </label>
                ))}
              </div>
            </Group>
            <Field {...fieldProps('title')} max={LIMITS.title} autoComplete="off" />
            {similar.length > 0 && (
              <div className="rounded-control border border-line bg-subtle p-3">
                <p className="text-sm font-semibold text-ink">Is it one of these? They are already on the map.</p>
                <ul>
                  {similar.map((p) => (
                    <li key={p.id}>
                      <a href={`${MAP_PATH}?place=${encodeURIComponent(p.id)}`} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center text-[15px] ${TEXT_LINK}`}>
                        {p.name}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Field {...fieldProps('category')} optional options={CATEGORIES[draft.kind]} />
            <Field {...fieldProps('address')} max={LIMITS.address} autoComplete="off" hint="Give an address, a point on the map, or both." />
            <div className="space-y-2">
              {showMap ? (
                <PointPicker point={draft.point} onPick={pickPoint} focusOnOpen={focusMap} invalid={!!errors.point} />
              ) : (
                <button type="button" id={fieldId('point')} className={ACTION_BUTTON} onClick={() => {
                    setFocusMap(true)
                    setShowMap(true)
                  }}>
                  Add a point on the map
                </button>
              )}
              {errors.point && <p id={`${fieldId('point')}-err`} className="text-sm font-medium text-warn-ink">{errors.point}</p>}
            </div>
            <Field
              {...fieldProps('website')}
              optional
              type="url"
              inputMode="url"
              autoComplete="off"
              max={LIMITS.website}
              onBlur={() => patchDraft({ website: normaliseWebsite(draft.website) })}
            />
            <Field {...fieldProps('description')} rows={4} max={LIMITS.description} />
            <Field {...fieldProps('reason')} optional rows={3} max={LIMITS.reason} />
            <Field {...fieldProps('contactName')} optional max={LIMITS.contactName} autoComplete="name" />
            <Field {...fieldProps('contactEmail')} type="email" inputMode="email" autoComplete="email" max={LIMITS.contactEmail} />
            <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <input name="company_fax" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
            </div>

            <div className="space-y-2">
              <p className={P}>The team reviews every request. Sending one does not guarantee that it will be included.</p>
              <p className={P}>
                We use your name and email only to contact you about this request. The team can see them; they are never shown on the map.
              </p>
              <button
                type="button"
                className={`${TEXT_LINK} inline-flex min-h-11 items-center`}
                onClick={() => {
                  closeRequest()
                  openAbout()
                }}
              >
                Read the privacy text
              </button>
            </div>
            <div role="alert">
              {(note.message || lines.length > 0) && (
                <div className="space-y-1 rounded-control border border-error-edge bg-warn-bg p-3 text-sm text-warn-ink">
                  {note.message && <p className="font-semibold">{note.message}</p>}
                  {lines.length > 0 && (
                    <ul className="list-disc pl-5">
                      {lines.map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            {mustSignIn ? (
              <button type="button" disabled={auth === 'redirecting'} onClick={() => void startSignIn()} className={PRIMARY}>
                {auth === 'redirecting' ? 'Opening sign-in…' : 'Sign in to send'}
              </button>
            ) : (
              <button ref={sendRef} type="submit" disabled={sending} className={PRIMARY}>
                {sending ? 'Sending…' : 'Send request'}
              </button>
            )}
          </form>
        )}
        <AuthMessage inDialog />
      </div>
    </dialog>
  )
}
