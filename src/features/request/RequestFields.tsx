// Labelled form controls for the request dialog: label, optional mark, hint, error and the ids that tie them together.
import type { InputHTMLAttributes, ReactNode } from 'react'
import { fieldId, type FieldName } from './form'

const CONTROL =
  'min-h-11 w-full rounded-control border bg-white px-3 py-2 text-base text-ink desk:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link'

interface Props extends Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'autoComplete' | 'inputMode'> {
  name: FieldName
  label: string
  optional?: boolean
  value: string
  onChange: (v: string) => void
  onBlur?: () => void
  error?: string
  hint?: string
  max?: number
  rows?: number
  options?: string[]
}

/** One input, textarea (rows) or select (options). Near the limit it says how many characters are left. */
export function Field({ name, label, optional, value, onChange, onBlur, error, hint, max, rows, options, ...input }: Props) {
  const id = fieldId(name)
  const left = max === undefined ? null : max - value.length
  const described = [hint && `${id}-hint`, left !== null && left <= max! / 10 && `${id}-left`, error && `${id}-err`].filter(Boolean).join(' ') || undefined
  const common = {
    id,
    name,
    value,
    maxLength: max,
    onBlur,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': described,
    className: `${CONTROL} ${error ? 'border-error-edge' : 'border-edge'}`,
  }
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
        {optional && <span className="font-normal text-ink-muted"> (optional)</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-[13px] text-ink-muted">
          {hint}
        </p>
      )}
      {options ? (
        <div className="relative">
          <select {...common} className={`${common.className} appearance-none pr-10`} onChange={(e) => onChange(e.target.value)}>
            <option value="">No category</option>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          <svg aria-hidden="true" focusable="false" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
      ) : rows ? (
        <textarea {...common} rows={rows} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...common} {...input} onChange={(e) => onChange(e.target.value)} />
      )}
      {left !== null && left <= max! / 10 && (
        <p id={`${id}-left`} className="text-[13px] text-ink-muted">
          {left} characters left
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="text-sm font-medium text-warn-ink">
          {error}
        </p>
      )}
    </div>
  )
}

export function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-semibold text-ink">{legend}</legend>
      {children}
    </fieldset>
  )
}
